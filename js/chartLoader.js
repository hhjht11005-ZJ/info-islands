// 按需使用原有的本機 Chart.js，避免登入時佔用頻寬。
let pending;
export function loadChart() {
  if (window.Chart) return Promise.resolve(window.Chart);
  return pending ??= new Promise(resolve => {
    const script = document.createElement("script");
    script.src = "./vendor/chart.umd.min.js";
    script.onload = script.onerror = () => {
      pending = null;
      resolve(window.Chart);
    };
    document.head.appendChild(script);
  });
}
