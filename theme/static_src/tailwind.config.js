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
    // Papéis e motivos de cada valor: DESIGN.md
    theme: {
        // Sem `extend`: só existem estes cantos, para nenhuma tela inventar outro.
        borderRadius: { none: '0', controle: '2px', painel: '4px', full: '9999px' },
        extend: {
            fontSize: {
                xs: ['.75rem', '1rem'],
                sm: ['.9375rem', '1.4rem'],
                base: ['1rem', '1.625rem'],
                lg: ['1.125rem', '1.75rem'],
                t3: ['1.5rem', '1.2'],
                t2: ['clamp(2rem, 1.7rem + 1.3vw, 2.625rem)', '1.12'],
                t1: ['clamp(2.375rem, 2rem + 1.6vw, 3.125rem)', '1.08'],
                display: ['clamp(2.9rem, 2rem + 3.6vw, 4.75rem)', '1.02'],
            },
            colors: {
                cream: escala('cream', [50, 100, 200, 300]),
                gold: escala('gold', [50, 100, 200, 300, 400, 500, 600, 700]),
                prata: escala('prata', [100, 200]),
                ink: cor('ink'),
                whatsapp: '#128C4A',
            },
            fontFamily: {
                serif: 'var(--font-titulo)',
                sans: ['Inter', 'system-ui', 'sans-serif'],
            },
            boxShadow: {
                soft: '0 18px 50px rgb(var(--ink) / 0.12)',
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
