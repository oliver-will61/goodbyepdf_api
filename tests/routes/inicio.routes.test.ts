import request from 'supertest'
import app from '../../src/app'

// a página inicial é estática: o conversor Python é mockado só para o app não tentar alcançá-lo
jest.mock('../../src/services/conversor.service')

// grupos de ferramentas da página inicial, na ordem do projeto, com os links das conversões de cada um (também na ordem)
const GRUPOS: Record<string, string[]> = {
    'de-pdf': ['/pages/pdf-para-docx.html', '/pages/pdf-para-pptx.html', '/pages/pdf-para-xlsx.html'],
    'em-pdf': ['/pages/xlsx-para-pdf.html'],
    outras: ['/pages/json-para-xlsx.html', '/pages/xlsx-para-json.html'],
}

/** Recorta a seção de um grupo de ferramentas (do <section data-grupo> até o seu </section>) */
function secaoDoGrupo(html: string, grupo: string): string {
    const inicio = html.indexOf(`<section data-grupo="${grupo}"`)
    expect(inicio).toBeGreaterThanOrEqual(0)
    return html.slice(inicio, html.indexOf('</section>', inicio))
}

/** Lista os href de páginas de conversão (/pages/...-para-...) na ordem em que aparecem */
function linksDeConversao(html: string): string[] {
    return [...html.matchAll(/href="(\/pages\/[a-z]+-para-[a-z]+\.html)"/g)].map((m) => m[1])
}

describe('página inicial: seções de ferramentas e filtros', () => {

    let html: string

    beforeAll(async () => {
        html = (await request(app).get('/').expect(200)).text
    })

    it('não tem mais a seção única "Ferramentas"', () => {
        expect(html).not.toContain('titulo-ferramentas')
    })

    it('o topo tem os botões de filtro no lugar dos atalhos para as conversões', () => {
        const destaque = html.slice(html.indexOf('<main'), html.indexOf('<div id="ferramentas"'))

        // nenhum link direto para uma conversão no topo
        expect(linksDeConversao(destaque)).toEqual([])

        // um botão "Todas" (ativo no início) e um por grupo, na ordem do projeto
        const filtros = [...destaque.matchAll(/data-filtro="([a-z-]+)" aria-pressed="(true|false)"/g)]
        expect(filtros.map((m) => m[1])).toEqual(['todas', ...Object.keys(GRUPOS)])
        expect(filtros.map((m) => m[2])).toEqual(['true', 'false', 'false', 'false'])
    })

    it('tem uma seção por grupo, na ordem do projeto, dentro de #ferramentas', () => {
        const ferramentas = html.slice(html.indexOf('<div id="ferramentas"'))
        const grupos = [...ferramentas.matchAll(/<section data-grupo="([a-z-]+)"/g)].map((m) => m[1])
        expect(grupos).toEqual(Object.keys(GRUPOS))
    })

    it.each(Object.entries(GRUPOS))('a seção "%s" tem só os cartões das suas conversões', (grupo, links) => {
        const secao = secaoDoGrupo(html, grupo)
        expect(secao).toContain(`aria-labelledby="titulo-${grupo}"`)
        expect(secao).toContain(`id="titulo-${grupo}"`)
        expect(linksDeConversao(secao)).toEqual(links)
    })

    it('os cartões usam o ícone de PDF com o texto "PDF" recortado da faixa no lugar do ícone genérico de documento', () => {
        const ferramentas = html.slice(html.indexOf('<div id="ferramentas"'))
        const conta = (texto: string, trecho: string) => texto.split(trecho).length - 1
        // viewBox 24 e traço 1.8 (como os outros ícones), contorno interrompido atrás da faixa, faixa com as letras recortadas e letras brancas só no modo claro
        const viewBox = '<svg class="size-6" fill="none" viewBox="0 0 24 24" stroke-width="1.8" stroke="currentColor"><path stroke-linecap="round" stroke-linejoin="round" d="M4.5 10.5V3.375'
        // contorno com as mesmas dimensões do documento do ícone do Word (x de 4.5 a 19.5, y de 2.25 a 21.75, cantos de raio 1.125)
        const contorno = 'd="M4.5 10.5V3.375c0-.621.504-1.125 1.125-1.125h8.625l5.25 5.25v13.125c0 .621-.504 1.125-1.125 1.125H5.625c-.621 0-1.125-.504-1.125-1.125V18M'
        const faixa = '<path fill="currentColor" fill-rule="evenodd" stroke="none" d="M3.75 10.5h12.75'
        const letrasClaro = '<path class="dark:hidden" fill="#fff" stroke="none" d="M6.46 14.83H5.84V16.3H4.85V12.2H6.46'
        // um ícone de PDF por cartão que envolve PDF (3 de "Converter de PDF" + 1 de "Converter em PDF")
        for (const trecho of [viewBox, contorno, faixa, letrasClaro]) {
            expect(conta(ferramentas, trecho)).toBe(4)
        }
        expect(conta(secaoDoGrupo(html, 'de-pdf'), contorno)).toBe(3)
        expect(conta(secaoDoGrupo(html, 'em-pdf'), contorno)).toBe(1)
        // nem o ícone genérico de documento nem a versão anterior (letras brancas sempre visíveis) aparecem mais
        expect(html).not.toContain('H8.25m2.25 0H5.625')
        expect(html).not.toContain('<path fill="#fff" stroke="none"')
        expect(html).not.toContain('d="M6.75 2.25h7.5l5.25 5.25')
        expect(html).not.toContain('viewBox="0.55 1.25 21.5 21.5"')
        expect(html).not.toContain('d="M5.25 10.5V3.75')
    })

    it('carrega e serve o script dos filtros', async () => {
        expect(html).toContain('<script type="module" src="/assets/js/pages/inicio.js"></script>')

        const script = await request(app).get('/assets/js/pages/inicio.js').expect(200)
        expect(script.text).toContain('[data-filtro]')
        expect(script.text).toContain('[data-grupo]')
    })

    it('o filtro não mexe na rolagem da página', async () => {
        const { text: script } = await request(app).get('/assets/js/pages/inicio.js').expect(200)
        // o clique só mostra/esconde seções: nada de rolar até as ferramentas
        expect(script).not.toMatch(/scrollIntoView|scrollTo|scrollBy/)
    })
})
