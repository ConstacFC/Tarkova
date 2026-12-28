# Uso: python3 testar_telas.py <pasta com dados de teste> <pasta para fotos>
import sys,json,pathlib,re
from playwright.sync_api import sync_playwright
fx,out=map(pathlib.Path,sys.argv[1:3]);out.mkdir(exist_ok=True);R=pathlib.Path(__file__).resolve().parent.parent
res=[];net=[]
def ok(n,c,x=''):
    res.append(bool(c));print('ok  ' if c else 'ERRO',n,x)
with sync_playwright() as p:
    b=p.chromium.launch(args=['--use-gl=swiftshader','--enable-webgl','--ignore-gpu-blocklist'])
    cx=b.new_context(viewport={'width':1500,'height':1000},locale='pt-BR',accept_downloads=True);pg=cx.new_page();err=[]
    pg.on('pageerror',lambda e:err.append(str(e)[:300]));pg.on('console',lambda m:err.append(m.text[:300]) if m.type in('error','warning') and 'GPU stall' not in m.text and 'GL Driver' not in m.text else None)
    offline=[False];eft=[]
    def rota(r):
        u=r.request.url
        if 'json.tarkov.dev' in u:
            net.append(u)
            if offline[0]:return r.abort()
            f=fx/(u.split('tarkov.dev/')[1].replace('/','__')+'.json');return r.fulfill(path=str(f),headers={'access-control-allow-origin':'*','content-type':'application/json'})
        if 'assets.tarkov.dev' in u:return r.fulfill(body='<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10"><rect width="10" height="10" fill="#456"/></svg>',content_type='image/svg+xml')
        if 'eftforge' in u:eft.append(u);return r.fulfill(body='<body style="background:#223;color:#fff">EFTForge '+str(len(eft)),content_type='text/html')
        return r.continue_()
    cx.route(re.compile('^https?://'),rota)
    pg.goto((R/'montador-de-kits.html').as_uri());pg.wait_for_selector('.arma');ok('lista de armas',pg.locator('.arma').count()>140,pg.locator('.arma').count())
    pg.screenshot(path=out/'1_armas.png')
    pg.fill('#busca','m4a1');pg.wait_for_timeout(100);ok('busca',pg.locator('.arma').count()==1);pg.locator('.arma').first.click();pg.wait_for_selector('#cards .card')
    card=lambda k:pg.locator(f'.card[data-k={k}] .n').inner_text()
    ok('M4A1 de fabrica',(card('ergo'),card('rv'),card('rh'),card('moa'),card('evo'))==('55,0','78,1','224,4','1,82','52,5'),(card('ergo'),card('rv'),card('rh'),card('moa'),card('evo'),card('st'),card('ads'),card('custo')))
    pg.wait_for_timeout(1500);pg.screenshot(path=out/'2_montar.png',full_page=True)
    pg.locator('.pc:has-text("M4SS")').click();pg.wait_for_selector('.op');ok('opcoes de coronha',pg.locator('.op').count()>5,pg.locator('.op').count())
    pg.locator('label:has-text("Só o que eu consigo") input').uncheck();a=card('ergo');alvo=pg.locator('.op[data-id="5d4406a8a4b9361e4f6eb8b7"]');
    if not alvo.count():pg.fill('#busca','PRS');pg.wait_for_timeout(200)
    alvo.hover();pg.wait_for_timeout(100);ok('previa ao passar o mouse',card('ergo')=='50,0' and 'se trocar' in pg.locator('.card').first.inner_text(),card('ergo'))
    pg.wait_for_timeout(300);pg.screenshot(path=out/'3_troca.png')
    alvo.click();pg.wait_for_timeout(200);ok('troca de peca',(card('ergo'),card('moa'))==('50,0','1,73'));ok('historico',pg.locator('.hist button').count()==2)
    pg.keyboard.press('Control+z') if not pg.evaluate("document.activeElement.id==='busca'") else pg.click('#bD');pg.wait_for_timeout(100);ok('desfazer',card('ergo')=='55,0');pg.click('#bR');ok('refazer',card('ergo')=='50,0')
    pg.locator('#graf .pt').first.click();ok('clicar no grafico volta',card('ergo')=='55,0');pg.locator('#graf .pt').nth(1).click();pg.locator('#graf button:has-text("Marcar ponto")').click();ok('marcar ponto','★' in pg.locator('.hist').inner_text())
    pg.locator('.chips button:has-text("Custo-benefício")').click();ok('custo-beneficio',pg.locator('text=por 1% de recuo').count()>0)
    t0=pg.locator('.op').first;t0.locator('button').click();pg.wait_for_timeout(150);ok('ja tenho',pg.locator('.op .g:has-text("Já tenho")').count()>=1)
    # conflitos
    n=pg.evaluate("""()=>0""");achou=False
    for i in range(pg.locator('.pc').count()):
        pg.locator('.pc').nth(i).click();pg.wait_for_timeout(60)
        if pg.locator('.op.no').count():achou=True;break
        while pg.locator('#lista').evaluate("e=>e.lastElementChild&&e.lastElementChild.style.height==='40px'"):pg.locator('#ops').evaluate("e=>e.scrollTop=e.scrollHeight");pg.wait_for_timeout(120)
        if pg.locator('.op.no').count():achou=True;break
    ok('conflitos avisados',achou,pg.locator('.op.no').first.inner_text()[:110].replace('\n',' ') if achou else '')
    if achou:
        pg.locator('.op.no').first.click();pg.wait_for_timeout(150);ok('resolver conflito','Conflito' not in pg.locator('#prob').inner_text(),pg.locator('#prob').inner_text()[:120]);pg.click('#bD')
    # 3D
    cv=pg.locator('#cv');bx=cv.bounding_box();pg.locator('#vis').scroll_into_view_if_needed();bx=cv.bounding_box();pg.mouse.click(bx['x']+bx['width']*.88,bx['y']+bx['height']*.48);pg.wait_for_timeout(300);ok('clique no 3D seleciona',pg.locator('#nm').inner_text()!='',pg.locator('#nm').inner_text())
    pg.locator('#exp').evaluate("e=>{e.value=100;e.oninput()}");pg.wait_for_timeout(700);cv.screenshot(path=out/'4_explodida.png')
    # EFTForge
    with cx.expect_page() as np:pg.locator('button:has-text("Abrir em 3D realista")').click()
    ok('janela do 3D realista','eftforge.com/?build=' in np.value.url or len(eft)>0);np.value.close()
    pg.locator('button:has-text("EFTForge 2D")').click();pg.wait_for_timeout(600);n0=len(eft);pg.click('#bD');pg.wait_for_timeout(300);antes=len(eft);pg.wait_for_timeout(2600);ok('EFTForge atualiza sozinho com espera',antes==n0 and len(eft)==n0+1,(n0,antes,len(eft)));ok('troca de quadro',pg.locator('.eft iframe.esp').count()==1)
    pg.locator('button:has-text("3D esquemático")').click()
    # gerador
    pg.locator('nav button:has-text("Gerador")').click();pg.locator('[data-g=mira] button:has-text("Red dot")').click();pg.locator('[data-g=sup] button:has-text("Com")').first.click();pg.locator('[data-g=modo] button:has-text("Caprichado")').click();pg.click('#bG');pg.wait_for_selector('.kit',timeout=90000);ok('gerador',pg.locator('.kit').count()==5,pg.locator('#gres p').first.inner_text());pg.wait_for_timeout(300);pg.screenshot(path=out/'5_gerador.png',full_page=True)
    pg.locator('input[type=number]').first.fill('1000');pg.click('#bG');pg.wait_for_function("!document.querySelector('#bG').disabled",timeout=90000);ok('orcamento impossivel avisa',pg.locator('text=Nenhum kit respeitou').count()==1);pg.locator('input[type=number]').first.fill('')
    pg.locator('input[placeholder^="Digite"]').first.fill('PRS');pg.wait_for_timeout(100);pg.locator('.form button:has-text("PRS")').first.click();pg.click('#bG');pg.wait_for_function("!document.querySelector('#bG').disabled",timeout=90000);x=pg.locator('.kit').all_inner_texts();ok('peca obrigatoria entra',x and all('PRS' in k for k in x));
    pg.locator('.kit button').first.click();pg.wait_for_selector('#cards');ok('usar kit gerado','Kit do gerador' in pg.locator('.hist').inner_text() and pg.locator('#prob').inner_text()=='',pg.locator('#prob').inner_text());pg.wait_for_timeout(900);pg.screenshot(path=out/'6_gerado.png',full_page=True)
    # salvar, comparar, codigo, compras
    pg.keyboard.press('Control+s');pg.fill('dialog input','Kit A');pg.locator('dialog button[type=submit]').click();pg.wait_for_timeout(200);pg.click('#bD');pg.keyboard.press('Control+s');pg.fill('dialog input','Kit B');pg.locator('dialog button[type=submit]').click();pg.wait_for_timeout(200)
    pg.locator('button:has-text("Lista de compras")').click();pg.wait_for_selector('#tot');tot=pg.locator('#tot').inner_text();pg.locator('dialog input[type=checkbox]').first.check();ok('lista de compras',pg.locator('#tot').inner_text()!=tot,pg.locator('#tot').inner_text());pg.locator('dialog select').select_option('fabrica');pg.wait_for_timeout(100);ok('compra com kit de fabrica',pg.locator('dialog h3:has-text("vem com a arma")').count()==1);pg.screenshot(path=out/'7_compras.png');pg.locator('dialog select').select_option('tenho');pg.locator('dialog button:has-text("Fechar")').click()
    pg.locator('nav button:has-text("Kits salvos")').click();ok('kits salvos',pg.locator('.kit').count()==2);[pg.locator('.kit input').nth(i).check() for i in(0,1)];pg.click('#bC');ok('comparar',pg.locator('dialog tbody tr').count()==11);pg.screenshot(path=out/'8_comparar.png');pg.locator('dialog button').click()
    cod=pg.evaluate("""()=>{const k=JSON.parse(localStorage['mk.kits'])[0];return 'MK1.'+LZString.compressToEncodedURIComponent(JSON.stringify({n:'Amigo',m:k.modo,t:k.t}))}""")
    imp=lambda s:(pg.locator('button:text-is("Importar")').first.click(),pg.fill('dialog textarea',s),pg.locator('dialog button:text-is("Importar")').click(),pg.wait_for_timeout(150));imp(cod);ok('importar codigo',pg.locator('.kit').count()==3);imp(eft[-1]);ok('importar link EFTForge',pg.locator('.kit').count()==4);imp('lixo<img src=x onerror=alert(1)>');ok('codigo invalido',pg.locator('.kit').count()==4)
    with pg.expect_download() as d:pg.locator('button:has-text("Exportar todos")').click()
    ok('exportar',len(json.load(open(d.value.path()))['kits'])==4)
    pg.locator('.kit button:has-text("Excluir")').first.click();ok('excluir pede confirmacao',pg.locator('.kit').count()==4);pg.locator('.kit button:has-text("Excluir mesmo")').click();ok('excluir',pg.locator('.kit').count()==3)
    # modos, idioma, config
    pg.locator('header button:text-is("Season")').click();pg.wait_for_selector('.av');ok('Season com aviso de preco','Season' in pg.locator('.av').inner_text());pg.locator('header button:text-is("PvE")').click();pg.wait_for_timeout(1500);pg.locator('header button:text-is("PvP")').click();pg.wait_for_timeout(500)
    pg.locator('nav button:has-text("Configurações")').click();pg.fill('[data-k=pen]','20');pg.locator('[data-k=pen]').blur();pg.locator('label:has-text("TrueErgo") input').check();pg.screenshot(path=out/'9_config.png');pg.locator('nav button:has-text("Montar")').click();pg.wait_for_selector('#cards');ok('TrueErgo opcional','TrueErgo' in pg.locator('.card[data-k=evo]').inner_text())
    pg.locator('header button:text-is("EN")').click();pg.wait_for_timeout(300);ok('ingles','Installed parts' in pg.inner_text('main'));pg.locator('nav button:has-text("Help")').click();ok('ajuda em ingles','How to use' in pg.inner_text('main'));pg.locator('header button:text-is("PT")').click();pg.screenshot(path=out/'10_ajuda.png')
    pg.locator('header button:has-text("Modo leve")').click();pg.locator('nav button:has-text("Montar")').click();ok('modo leve',pg.locator('#cv').count()==0);pg.locator('header button:has-text("Modo leve")').click()
    # v0.2: mapa, combinacoes, laser
    pg.locator('nav button:has-text("Gerador")').click();pg.locator('.form button:has-text("✕")').first.click() if pg.locator('.form button:has-text("✕")').count() else None
    ok('dicas nos botoes',all(pg.locator('[data-g=sup] button').nth(i).get_attribute('title') for i in range(3)))
    pg.locator('[data-g=modo] button:has-text("Rápido")').click();pg.locator('[data-g=mira] button:has-text("Luneta longa")').click();ok('minimo do otimizado',pg.locator('#evoMin').get_attribute('placeholder')=='2')
    pg.locator('[data-g=tat] button:has-text("Escolher modelo")').click();n=pg.locator('.tats .op').count();pg.locator('.tats .op').nth(1).click();tid=pg.locator('.tats .op[aria-checked=true]').get_attribute('data-id');ok('lista de lasers',n>3 and 'Evo' in pg.locator('.tats .op').first.inner_text(),(n,tid))
    pg.click('#bG');pg.wait_for_function("!document.querySelector('#bG').disabled",timeout=90000);ok('kit otimizado aparece',pg.locator('.kit[data-r=otimizado]').count()==1,pg.locator('.kit[data-r=otimizado]').inner_text()[:160].replace('\n',' '));np_=pg.locator('.pk').count();pg.locator('.pk').last.click();ok('mapa abre o kit',np_>=2 and pg.locator('#pkDet button').count()==1,np_);pg.locator('#gres').scroll_into_view_if_needed();pg.screenshot(path=out/'12_mapa.png',full_page=True)
    pg.locator('#pkDet button').click();pg.wait_for_selector('#cards');h0=pg.locator('.hist button').count()
    ok('laser escolhido no kit',pg.evaluate("i=>JSON.stringify(JSON.parse(localStorage['mk.atual.regular']).t).includes(i)",tid))
    pg.locator('.pc:has(.m:text-is("Ponta do cano"))').first.click() if pg.locator('.pc:has(.m:text-is("Ponta do cano"))').count() else pg.evaluate("[...document.querySelectorAll('.pc')].find(e=>/boca|ponta|muzzle/i.test(e.innerText)).click()")
    pg.locator('[data-aba=combo]').click();pg.wait_for_selector('.op.cj');k1=pg.locator('#ops p.m').nth(1).inner_text();a1=(card('rv'),card('evo'));linha=pg.locator('.op.cj:not(.at)').first;linha.hover();pg.wait_for_timeout(120);pv=card('rv');pg.screenshot(path=out/'13_combos.png');linha.click();pg.wait_for_timeout(200);ok('combinacao instala tudo',card('rv')==pv and pg.locator('.hist button').count()==h0+1 and pg.locator('.op.cj.at').count()==1,(k1,a1,pv));pg.click('#bD');ok('um desfazer reverte',(card('rv'),card('evo'))==a1)
    pg.locator('#cjT').click();k2=pg.locator('#ops p.m').nth(1).inner_text();ok('mostrar todas',int(re.sub(r'\D','',k2.split()[0]))>=int(re.sub(r'\D','',k1.split()[0])),k2);pg.locator('#cjT').click()
    if pg.locator('[data-g=cjsup]').count():pg.locator('[data-g=cjsup] button:text-is("Com")').click();ok('filtro de supressor',pg.locator('.op.cj:not(.at)').count()==pg.locator('.op.cj:not(.at):has-text("supressor")').count());pg.locator('[data-g=cjsup] button:has-text("Tanto")').click()
    pg.locator('[data-aba=peca]').click();ok('volta para peca por peca',pg.locator('.op.cj').count()==0 and pg.locator('.op').count()>0)
    # listas de modelo de mira e cano
    pg.locator('nav button:has-text("Gerador")').click();pg.locator('[data-g=mira] button:has-text("Red dot")').click();pg.locator('[data-g=mira] button:has-text("Escolher modelo")').click();lm=pg.locator('.tats[aria-label="Mira"]');ok('lista de miras ja filtrada',lm.locator('.op').count()>3 and pg.locator('[data-f=mira] [aria-pressed=true]').inner_text().startswith('Red dot') and pg.locator('#evoMin').get_attribute('placeholder')=='-5',lm.locator('.op').count())
    pg.locator('[data-f=mira] button:has-text("Luneta longa")').click();lm.locator('.op').nth(2).click();mid=lm.locator('[aria-checked=true]').get_attribute('data-id');ok('minimo acompanha a mira escolhida',pg.locator('#evoMin').get_attribute('placeholder')=='2')
    pg.locator('[data-g=cano] button:has-text("Escolher modelo")').click();lc=pg.locator('.tats[aria-label="Cano"]');n=lc.locator('.op').count();lc.locator('.op').nth(3).click();cid=lc.locator('[aria-checked=true]').get_attribute('data-id');ok('lista de canos','R ' in lc.inner_text() and n>5,(n,lc.locator('.op').nth(3).inner_text().replace('\n',' ')));pg.locator('[data-b=mira]').fill('zzzz');ok('busca de modelo',lm.locator('.op').count()==0);pg.locator('[data-b=mira]').fill('');pg.locator('.tats').first.scroll_into_view_if_needed();pg.screenshot(path=out/'14_modelos.png')
    pg.click('#bG');pg.wait_for_function("!document.querySelector('#bG').disabled",timeout=90000);pg.locator('.kit .prim').nth(1).click();pg.wait_for_selector('#cards');a=pg.evaluate("JSON.stringify(JSON.parse(localStorage['mk.atual.regular']).t)");ok('kit sai com a mira e o cano escolhidos',mid in a and cid in a)
    pg.locator('nav button:has-text("Gerador")').click();ok('escolhas continuam ao voltar',pg.locator('.tats [data-id="'+mid+'"][aria-checked=true]').count()==1 and pg.locator('.tats [data-id="'+cid+'"][aria-checked=true]').count()==1);pg.locator('nav button:has-text("Montar")').click();pg.wait_for_selector('#cards')
    # offline e reabrir
    offline[0]=True;k=len(net);pg.reload();pg.wait_for_selector('#cards');ok('reabre sem internet, no mesmo kit',len(net)==k)
    pg.locator('header button:has-text("Atualizar dados")').click();pg.wait_for_timeout(600);ok('atualizar sem internet avisa e mantem',pg.locator('.toast').count()>=1 and pg.locator('#cards').count()==1)
    for w,h,n in((1100,800,'medio'),(420,850,'celular')):
        pg.set_viewport_size({'width':w,'height':h});pg.wait_for_timeout(600);ok('sem rolagem lateral '+n,pg.evaluate('document.documentElement.scrollWidth<=innerWidth+1'),pg.evaluate('document.documentElement.scrollWidth'));pg.screenshot(path=out/f'11_{n}.png')
    print('mensagens de erro:',[e for e in err if 'ERR_FAILED' not in e][:8]);b.close()
print(sum(res),'de',len(res))
