const assert = require('node:assert/strict');
const http = require('node:http');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { createD1Adapter } = require('./cf-worker.cjs');
const { system } = require('./student-records.cjs');

const N = 100;

async function run() {
  const workerMod = await import(pathToFileURL(path.resolve('backend/cf-worker/src/index.js')).href);
  const worker = workerMod.default;
  const DB = createD1Adapter();
  const env = { DB };

  const srv = http.createServer(async (req, res) => {
    const chunks = [];
    for await (const chunk of req) chunks.push(chunk);
    const body = Buffer.concat(chunks);
    const url = `http://127.0.0.1:${srv.address().port}${req.url}`;
    const workerRes = await worker.fetch(new Request(url, {
      method: req.method,
      headers: req.headers,
      body: req.method === 'GET' || req.method === 'HEAD' || req.method === 'OPTIONS' ? undefined : body
    }), env);
    res.writeHead(workerRes.status, Object.fromEntries(workerRes.headers.entries()));
    res.end(Buffer.from(await workerRes.arrayBuffer()));
  });

  await new Promise((r) => srv.listen(0, '127.0.0.1', r));
  const endpoint = `http://127.0.0.1:${srv.address().port}`;
  const postJson = async (payload) => {
    const r = await fetch(endpoint, {
      method: 'POST',
      headers: { 'content-type': 'text/plain;charset=utf-8' },
      body: JSON.stringify(payload)
    });
    return r.json();
  };

  try {
    const reg = await postJson({ action: 'register_teacher', schoolName: '百人雲端國中', teacherName: '張老師', account: 'cf_load', password: 'pw123456' });
    assert.equal(reg.status, 'ok', reg.message);
    const tid = reg.teacher.teacherId;

    const sim = system();
    const browsers = Array.from({ length: N }, () =>
      sim.load(`?t=${tid}`, new Map([['island_teacher_id', tid]]), (url, opt) =>
        fetch(String(url).startsWith('http') ? url : endpoint, opt)
      )
    );
    const studentArgs = (i, pin) => ({
      grade: 7,
      room: i < 50 ? 1 : 2,
      seat: (i % 50) + 1,
      name: `學生${i + 1}`,
      pinCode: pin
    });

    const measure = async (scenario, fn) => {
      const start = performance.now();
      const results = await Promise.all(browsers.map(async (b, i) => {
        const t = performance.now();
        const r = await fn(b, i);
        return { ok: Boolean(r && r.ok), ms: Math.round(performance.now() - t), msg: r && r.msg };
      }));
      const times = results.map((r) => r.ms).sort((a, b) => a - b);
      const report = {
        scenario,
        clients: N,
        success: results.filter((r) => r.ok).length,
        failed: results.filter((r) => !r.ok).length,
        elapsedMs: Math.round(performance.now() - start),
        medianMs: times[49],
        p95Ms: times[94],
        maxMs: times[99]
      };
      assert.equal(report.success, N, JSON.stringify({ report, sampleErr: results.find((r) => !r.ok) }));
      console.log(JSON.stringify(report));
    };

    // Wave 1: 100 freshmen simultaneously setting their own personal PIN (no precreate)
    await measure('100 freshmen setting own PINs simultaneously (Worker + D1)', (b, i) =>
      b.S.login({ ...studentArgs(i, String(1000 + i)), isConfirmSetup: true })
    );
    assert.equal(DB.sqlite.prepare('SELECT COUNT(*) AS c FROM students WHERE teacher_id = ?').get(tid).c, N);
    assert.equal(new Set(browsers.map((b) => b.S.profile.studentToken)).size, N);

    // Wave 2: 100 returning students logging in simultaneously
    await measure('100 returning students logging in simultaneously (Worker + D1)', (b, i) =>
      b.S.login(studentArgs(i, String(1000 + i)))
    );

    // Wave 3: 100 students changing their own PINs simultaneously
    await measure('100 students changing own PINs simultaneously (Worker + D1)', (b, i) =>
      b.S.changeStudentPin({ currentPin: String(1000 + i), newPin: String(5000 + i) })
    );

    // Verify new PINs work
    await measure('100 returning logins with newly changed PINs (Worker + D1)', (b, i) =>
      b.S.login(studentArgs(i, String(5000 + i)))
    );

    // Wave 4: 100 students submitting quizzes simultaneously
    await measure('100 students submitting quizzes simultaneously (Worker + D1)', async (b) => {
      b.A.lockPreset();
      await b.quiz('sys-1', 'easy', 3);
      return { ok: true };
    });
    assert.equal(DB.sqlite.prepare('SELECT COUNT(*) AS c FROM quiz_history WHERE teacher_id = ?').get(tid).c, N);
  } finally {
    srv.closeAllConnections();
    srv.close();
  }
}

run().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
