/* Shared curriculum references and explicitly scheduled extended classroom activities. */
(() => {
  const islands = window.ISLANDS || [];
  window.CURRICULUM_STANDARDS = Object.fromEntries(islands.flatMap(island => island.standards.map(standard => [standard.code, standard])));
  window.CONTENT ||= {};
  window.prepareCurriculum = (id) => {
    // 選項輪替依課綱的單元位置計算，不能依下載先後決定。
    let offset = 0;
    for (const island of islands) {
      const first = offset;
      offset += island.sequence.length;
      if (id && island.id !== id) continue;
      island.sequence.forEach((unit, index) => {
        const content = window.CONTENT[`${island.id}-${index + 1}`];
        if (!content || content.curriculumVersion) return;
        content.curriculumVersion = '2026-12-records-2';
        const lesson = content.lesson;
        const minutes = lesson.flow.reduce((sum, phase) => sum + phase.min, 0);
        let remaining = unit.hours * 45 - minutes;
        let session = 1;
        while (remaining > 0) {
          const min = Math.min(45, remaining);
          const last = remaining <= 45;
          lesson.flow.push({
            phase: last ? '延伸實作成果檢核與修正' : `延伸實作與同儕測試 ${session}`,
            min,
            teacher: last
              ? `依「${unit.unit}」的學習目標檢核「${unit.activity}」成果，請學生說明使用的概念、測試證據及修正理由。`
              : `延續「${unit.activity}」，以「${unit.topics}」為檢核重點，安排小組實作、交換測試與個別指導。`,
            student: last
              ? `展示「${unit.activity}」成果，記錄一項測試發現，完成修正並說明如何符合本單元目標。`
              : `完成「${unit.activity}」的小組版本，交換測試，記下問題、測試結果及下一次要修改的步驟。`
          });
          remaining -= min;
          session++;
        }
        // All views share the same published option order, including teacher projection.
        for (const level of Object.values(content.quiz.levels)) {
          level.questions.forEach((question, questionIndex) => {
            if (question.type !== 'single') return;
            const target = ((first + index) * level.questions.length + questionIndex) % question.options.length;
            const answer = question.options[question.answer];
            const options = question.options.filter((_, i) => i !== question.answer);
            options.splice(target, 0, answer);
            question.options = options;
            question.answer = target;
          });
        }
      });
    }
  };
  if (Object.keys(window.CONTENT).length) window.prepareCurriculum();
})();
