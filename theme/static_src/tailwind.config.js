// As cores são variáveis CSS impressas pelo base.html a partir do tema
// escolhido no painel (loja/tema.py): trocar a paleta não exige recompilar.
const cor = (nome) => `rgb(var(--${nome}) / <alpha-value>)`;
const escala = (nome, tons) => Object.fromEntries(tons.map((t) => [t, cor(`${nome}-${t}`)]));

module.exports = {
    content: { files: [
        '../../**/templates/**/*.html',
        '../../static/assets/js/**/*.js',
        // Classes dos campos de formulário
        '../../{loja,painel,accounts}/forms.py',
    ],
    // Uma classe colada em `%}` ou `{%` não seria reconhecida; as que estão
    // dentro da tag (classe='...') continuam valendo.
    transform: { html: (s) => `${s} ${s.replace(/\{%.*?%\}|\{\{.*?\}\}/g, ' ')}` } },
    theme: {
        extend: {
            colors: {
                cream: escala('cream', [50, 100, 200, 300]),
                gold: escala('gold', [50, 100, 200, 300, 400, 500, 600, 700]),
                ink: cor('ink'),
            },
            fontFamily: {
                serif: 'var(--font-titulo)',
                sans: ['Inter', 'system-ui', 'sans-serif'],
            },
            boxShadow: {
                soft: '0 18px 50px rgb(var(--ink) / 0.12)',
                card: '0 8px 24px rgb(var(--ink) / 0.07)',
            },
            keyframes: {
                surge: {
                    '0%': { opacity: '0', transform: 'translateY(10px)' },
                    '100%': { opacity: '1', transform: 'none' },
                },
            },
            animation: { surge: 'surge .3s ease both' },
        },
    },
    plugins: [require('@tailwindcss/forms')],
};
