/* script.js — client-side logic for scientific calculator
   Author: Priyanshu — contact showlittlemercy@gmail.com
*/

const resultEl = document.getElementById('result');
const historyEl = document.getElementById('history');
const buttons = document.getElementById('buttons');
const equalsBtn = document.getElementById('equals');
const angleToggle = document.getElementById('angleToggle');

let expr = '';            // expression string shown/edited
let mem = 0;              // memory store
let lastResult = null;

document.getElementById('year').textContent = new Date().getFullYear();

/* Utility functions */
function render() {
    historyEl.textContent = expr || '';
    resultEl.textContent = expr ? expr : '0';
}

function insertText(txt) {
    expr += txt;
    render();
}

/* Event delegation for buttons */
buttons.addEventListener('click', (e) => {
    const btn = e.target.closest('button');
    if (!btn) return;

    if (btn.dataset.insert) {
        // insert symbol/text
        insertText(btn.dataset.insert);
        animatePress(btn);
        return;
    }

    if (btn.dataset.action) {
        const action = btn.dataset.action;
        handleAction(action, btn);
        animatePress(btn);
        return;
    }

    if (btn.id === 'equals') {
        compute();
        animateEquals();
    }
});

/* mem buttons */
document.getElementById('memStore').addEventListener('click', () => {
    try {
        const val = Number(evaluateExpression(expr || String(lastResult || 0)));
        if (!isNaN(val)) {
            mem += val;
            flashMessage('Memory updated (M+)');
        }
    } catch (e) { flashError('Memory error') }
});
document.getElementById('memRecall').addEventListener('click', () => {
    insertText(String(mem));
});
document.getElementById('memClear').addEventListener('click', () => {
    mem = 0;
    flashMessage('Memory cleared (MC)');
});
document.getElementById('percent').addEventListener('click', () => {
    insertText('%');
});

/* clear/back actions */
function handleAction(action, btn) {
    if (action === 'clear') {
        expr = '';
        lastResult = null;
        render();
    } else if (action === 'back') {
        expr = expr.slice(0, -1);
        render();
    } else if (action === '(' || action === ')') {
        insertText(action);
    } else if (action === 'const') {
        const v = btn.dataset.value;
        if (v === 'pi') insertText('π');
    }
}

/* keyboard support */
window.addEventListener('keydown', (e) => {
    const allowed = '0123456789.+-*/()%^';
    if (allowed.includes(e.key)) {
        const map = { '/': '÷', '*': '×' };
        insertText(map[e.key] || e.key);
        e.preventDefault();
    }

    if (e.key === 'Enter' || e.key === '=') {
        e.preventDefault(); compute();
    }
    if (e.key === 'Backspace') {
        expr = expr.slice(0, -1); render();
    }
});

/* animation helpers */
function animatePress(btn) {
    btn.animate([{ transform: 'scale(.98)' }, { transform: 'scale(1)' }], { duration: 120, easing: 'ease-out' });
}

function animateEquals() {
    equalsBtn.classList.add('result-glow');
    setTimeout(() => equalsBtn.classList.remove('result-glow'), 700);
}

/* small visual feedback */
function flashMessage(msg) {
    resultEl.textContent = msg;
    resultEl.animate([{ opacity: 0.2 }, { opacity: 1 }], { duration: 420 });
    setTimeout(render, 900);
}
function flashError(msg) {
    resultEl.textContent = msg;
    resultEl.style.color = '#ff6b6b';
    setTimeout(() => { resultEl.style.color = ''; render(); }, 900);
}

/* Evaluate button */
function compute() {
    if (!expr) return;
    try {
        const val = evaluateExpression(expr);
        lastResult = val;
        historyEl.textContent = expr + ' =';
        resultEl.textContent = formatResult(val);
        expr = String(val); // allow chaining
    } catch (e) {
        console.error(e);
        flashError('Error');
    }
}

/* Formatting */
function formatResult(v) {
    if (Math.abs(v) > 1e12 || (Math.abs(v) < 1e-6 && v !== 0)) {
        return v.toExponential(10).replace(/(?:\.0+|(\.\d+?)0+)e/, '$1e');
    }
    return Number.isInteger(v) ? String(v) : String(Number(v.toPrecision(12))).replace(/(?:\.0+|(\.\d+?)0+)$/, '$1');
}

/* Expression evaluator
   - Replaces calculator tokens with JavaScript-friendly code
   - Provides factorial (!), percent, constants, and trig handling (degrees toggle)
   - Uses new Function with sanitized replacements (local-only)
*/
function evaluateExpression(input) {
    if (!input) return 0;
    let s = String(input);

    // normalize characters
    s = s.replace(/×/g, '*').replace(/÷/g, '/').replace(/\^/g, '**').replace(/π/g, 'PI');

    // percent handling: convert "x%" to "(x/100)"
    s = s.replace(/([0-9.]+)%/g, '($1/100)');

    // handle factorial: replace e.g. 5! or (expr)! with factorial(...) calls
    // regex finds (something)!
    s = s.replace(/([0-9.]+|\([^()]+\))!/g, (m, p1) => {
        return `fact(${p1})`;
    });

    // safe function names map
    const fnMap = {
        'ln(': 'log(',
        'log(': 'log10(',
        'sqrt(': 'sqrt(',
        'asin(': 'asin(',
        'acos(': 'acos(',
        // 'sin/ cos / tan ' are left as-is
    };

    // replace textual ln, log, sqrt (we keep as-is but normalize)
    s = s.replace(/\bln\(/g, 'ln(');
    s = s.replace(/\blog\(/g, 'log(');
    s = s.replace(/\bsqrt\(/g, 'sqrt(');

    // We'll transform to JS with Math.* functions. Also handle degrees toggle.
    // Build a transformed string using allowed Math functions + helpers fact, ln, log10, pow, sqrt, PI, E.
    // Replace function names with custom wrappers: sin( -> __sin__(
    // To avoid accidental name collisions, we'll use unique wrapper names then pass functions.

    // Replace occurrence of function names with wrapper names
    const wrappers = {
        'sin\\(': '__sin__(',
        'cos\\(': '__cos__(',
        'tan\\(': '__tan__(',
        'asin\\(': '__asin__(',
        'acos\\(': '__acos__(',
        'atan\\(': '__atan__(',
        'ln\\(': '__ln__(',
        'log\\(': '__log10__(',
        'sqrt\\(': 'Math.sqrt('
    };
    for (const [k, v] of Object.entries(wrappers)) {
        s = s.replace(new RegExp(k, 'g'), v);
    }

    // Now remove any disallowed characters (allow numbers, operators, letters, parentheses, decimal, _)
    if (/[^0-9\+\-\*\/\%\.\(\)\,\sEPI__a-zA-Z\!\^]/.test(s)) {
        // Keep safe: if something odd present, throw
        // But allow % was handled, ! handled, and we've replaced π to PI.
        // If weird char appears, reject
        throw new Error('Invalid characters in expression');
    }

    // Helpers
    function fact(n) {
        n = Number(n);
        if (n < 0) throw new Error("Factorial of negative");
        if (!Number.isInteger(n)) {
            // gamma function approx: use factorial for integers only (simple)
            // fallback: use gamma ~ approximate via Lanczos would be heavy; disallow for now
            throw new Error("Factorial only for integers");
        }
        let res = 1;
        for (let i = 2; i <= n; i++) res *= i;
        return res;
    }

    function toRadians(deg) { return deg * Math.PI / 180; }
    const useDegrees = angleToggle.checked; // checked = Degrees

    // wrappers implementation to pass into Function
    const __sin__ = (x) => useDegrees ? Math.sin(toRadians(x)) : Math.sin(x);
    const __cos__ = (x) => useDegrees ? Math.cos(toRadians(x)) : Math.cos(x);
    const __tan__ = (x) => useDegrees ? Math.tan(toRadians(x)) : Math.tan(x);
    const __asin__ = (x) => useDegrees ? (Math.asin(x) * 180 / Math.PI) : Math.asin(x);
    const __acos__ = (x) => useDegrees ? (Math.acos(x) * 180 / Math.PI) : Math.acos(x);
    const __atan__ = (x) => useDegrees ? (Math.atan(x) * 180 / Math.PI) : Math.atan(x);
    const __ln__ = (x) => Math.log(x);
    const __log10__ = (x) => Math.log10 ? Math.log10(x) : Math.log(x) / Math.LN10;

    // Build a secure function to evaluate:
    // We expose only numeric constants and helper wrappers
    const sandboxArgs = ['fact', '__sin__', '__cos__', '__tan__', '__asin__', '__acos__', '__atan__', '__ln__', '__log10__', 'PI', 'E', 'Math'];
    const sandboxVals = [fact, __sin__, __cos__, __tan__, __asin__, __acos__, __atan__, __ln__, __log10__, Math.PI, Math.E, Math];

    // Now final expression: replace 'PI' and 'E' to variables PI, E are passed in
    // Example final string: "(__sin__(30) + fact(3))*Math.pow(2,3)"
    // Note '**' is allowed for exponent.

    try {
        const fn = new Function(...sandboxArgs, `return (${s});`);
        const out = fn(...sandboxVals);
        if (typeof out === 'number' && isFinite(out)) return out;
        else throw new Error('Non-numeric result');
    } catch (err) {
        // convert some common errors to friendly messages
        throw err;
    }
}
