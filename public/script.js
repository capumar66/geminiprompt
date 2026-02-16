// ── DOM Elements ────────────────────────────────────────────────────
const promptInput = document.getElementById('promptInput');
const generateBtn = document.getElementById('generateBtn');
const charCount = document.getElementById('charCount');
const errorMsg = document.getElementById('errorMsg');
const errorText = document.getElementById('errorText');
const outputSection = document.getElementById('outputSection');
const outputContent = document.getElementById('outputContent');
const copyBtn = document.getElementById('copyBtn');
const downloadBtn = document.getElementById('downloadBtn');
const outputModeToggle = document.getElementById('outputModeToggle');
const labelMarkdown = document.getElementById('labelMarkdown');
const labelPlain = document.getElementById('labelPlain');

let currentMarkdown = '';

// ── Output rendering helper ─────────────────────────────────────────
function renderOutput() {
    const isPlain = outputModeToggle.checked;

    // Update label highlights (always, even without content)
    labelMarkdown.classList.toggle('output-mode-toggle__label--active', !isPlain);
    labelPlain.classList.toggle('output-mode-toggle__label--active', isPlain);

    if (!currentMarkdown) return;

    if (isPlain) {
        // Plain text mode
        const pre = document.createElement('pre');
        pre.className = 'plaintext-output';
        pre.textContent = currentMarkdown;
        outputContent.innerHTML = '';
        outputContent.appendChild(pre);
        downloadBtn.disabled = true;
        downloadBtn.style.opacity = '0.35';
        downloadBtn.style.pointerEvents = 'none';
    } else {
        // Markdown mode
        outputContent.innerHTML = marked.parse(currentMarkdown);
        downloadBtn.disabled = false;
        downloadBtn.style.opacity = '1';
        downloadBtn.style.pointerEvents = 'auto';
    }
}

// ── Toggle change (re-render existing output) ───────────────────────
outputModeToggle.addEventListener('change', () => {
    renderOutput();
});

// ── Character counter ───────────────────────────────────────────────
promptInput.addEventListener('input', () => {
    const len = promptInput.value.length;
    charCount.textContent = `${len.toLocaleString('it-IT')} caratter${len === 1 ? 'e' : 'i'}`;
});

// ── Generate ────────────────────────────────────────────────────────
generateBtn.addEventListener('click', async () => {
    const prompt = promptInput.value.trim();
    if (!prompt) {
        showError('Inserisci un prompt prima di generare.');
        return;
    }

    hideError();
    setLoading(true);

    try {
        const isPlain = outputModeToggle.checked;
        const res = await fetch('/api/generate', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ prompt, plainText: isPlain }),
        });

        if (!res.ok) {
            const data = await res.json().catch(() => ({}));
            throw new Error(data.error || `Errore HTTP ${res.status}`);
        }

        const data = await res.json();
        currentMarkdown = data.markdown;

        // Render output using current mode
        renderOutput();
        outputSection.hidden = false;

        // Smooth scroll to output
        outputSection.scrollIntoView({ behavior: 'smooth', block: 'start' });
    } catch (err) {
        showError(err.message);
    } finally {
        setLoading(false);
    }
});

// ── Copy markdown ───────────────────────────────────────────────────
copyBtn.addEventListener('click', async () => {
    if (!currentMarkdown) return;

    try {
        await navigator.clipboard.writeText(currentMarkdown);
        showToast('Markdown copiato negli appunti ✓');
    } catch {
        // Fallback
        const ta = document.createElement('textarea');
        ta.value = currentMarkdown;
        document.body.appendChild(ta);
        ta.select();
        document.execCommand('copy');
        document.body.removeChild(ta);
        showToast('Markdown copiato ✓');
    }
});

// ── Download DOCX ───────────────────────────────────────────────────
downloadBtn.addEventListener('click', async () => {
    if (!currentMarkdown) return;

    downloadBtn.disabled = true;
    downloadBtn.style.opacity = '0.6';

    try {
        const res = await fetch('/api/docx', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ markdown: currentMarkdown }),
        });

        if (!res.ok) {
            const data = await res.json().catch(() => ({}));
            throw new Error(data.error || `Errore DOCX: HTTP ${res.status}`);
        }

        const blob = await res.blob();
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = 'gemini-output.docx';
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        URL.revokeObjectURL(url);

        showToast('File DOCX scaricato ✓');
    } catch (err) {
        showError(err.message);
    } finally {
        downloadBtn.disabled = false;
        downloadBtn.style.opacity = '1';
    }
});

// ── Ctrl+Enter shortcut ─────────────────────────────────────────────
promptInput.addEventListener('keydown', (e) => {
    if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
        e.preventDefault();
        generateBtn.click();
    }
});

// ── Helpers ──────────────────────────────────────────────────────────
function setLoading(on) {
    generateBtn.classList.toggle('btn--loading', on);
    generateBtn.disabled = on;
    promptInput.disabled = on;
}

function showError(msg) {
    errorText.textContent = msg;
    errorMsg.hidden = false;
}

function hideError() {
    errorMsg.hidden = true;
}

function showToast(msg) {
    // Remove existing toast if any
    const existing = document.querySelector('.toast');
    if (existing) existing.remove();

    const toast = document.createElement('div');
    toast.className = 'toast';
    toast.textContent = msg;
    document.body.appendChild(toast);

    requestAnimationFrame(() => {
        toast.classList.add('toast--visible');
    });

    setTimeout(() => {
        toast.classList.remove('toast--visible');
        setTimeout(() => toast.remove(), 400);
    }, 2500);
}
