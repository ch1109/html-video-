/* p5 启动时会联网取报错文案的翻译；渲染时断网，这一个请求直接回空表，其余照旧。 */
const real = window.fetch; window.fetch = (u, ...a) => (/p5@.*translations/.test(String(u)) ? Promise.resolve(new Response("{}", { headers: { "Content-Type": "application/json" } })) : real(u, ...a));
