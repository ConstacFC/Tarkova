# Gera dados de TESTE no formato da API json.tarkov.dev. Arvore de pecas real; numeros ficticios (menos a M4A1).
import json,random,re,sys,os
base,loc,out=sys.argv[1:4]
D=json.load(open(base))['items'];en=json.load(open(loc+'/en.json'));po=json.load(open(loc+'/po.json'));PR=json.load(open(loc+'/prices.json'));GP=json.load(open(loc+'/globals.json'))['ItemPresets']
MAP={'Collimator':'reflex-sight','CompactCollimator':'compact-reflex-sight','AssaultScope':'assault-scope','OpticScope':'scope','SpecialScope':'special-scope','MuzzleCombo':'comb-muzzle-device','Charge':'charging-handle','TacticalCombo':'comb-tact-device','Launcher':'ubgl','Shaft':'auxiliary-mod','Pistol':'handgun'}
def slug(i):
    n=D[i]['_name'];return MAP.get(n) or re.sub(r'(?<!^)(?=[A-Z])','-',n).lower()
def chain(i):
    r=[];p=D[i]['_parent']
    while p in D: r.append(p);p=D[p]['_parent']
    return r
WEAPON='5422acb9af1c889c16000029';MOD='5448fe124bdc2da5018b4567';AMMO='5485a8684bdc2da71d8b4567'

m4p=[x for x in GP.values() if x.get('_encyclopedia')=='5447a9cd4bdc2dbd208b4567'][0]
print([en.get(i['_tpl']+' ShortName') for i in m4p['_items']])

order=[(.75,48,0),(.08,3,0),(.117,-1.5,0),(.27,5,-.01),(.509,-12,-.074),(.064,-1,-.05),(.15,-1,0),(.193,4,0),(.129,7,0),(.15,-1,0),(.162,-2,-.005),(.24,6,-.205),(.035,.5,0)]
ids_real={'5d4406a8a4b9361e4f6eb8b7':(.781,1,-.24)}
ids_real.update({x['_tpl']:v for x,v in zip(m4p['_items'],order)})
items={};T=['54cb50c76803fa8b248b4571','58330581ace78e27b8b10cee','5935c25fb3acc3127c3d8cd9','5a7c2eca46aef81a7ca2145d','5c0647fdd443bc2504c2d371']
def slots(p):
    return [{'id':s['_id'],'nameId':s['_name'],'name':s['_name'].upper(),'required':bool(s.get('_required')),'filters':{'allowedCategories':[],'allowedItems':s['_props']['filters'][0]['Filter'] if s['_props'].get('filters') else [],'excludedCategories':[],'excludedItems':[]}} for s in p.get('Slots') or []]
for i,v in D.items():
    if v['_type']!='Item':continue
    c=chain(i)
    if not c:continue
    k='gun' if WEAPON in c else 'mods' if MOD in c else 'ammo' if AMMO in c else None
    if not k or (i+' Name') not in en:continue
    R=random.Random(i);p=v['_props'];cat=slug(c[0]);pr=PR.get(i) or R.randint(3000,60000)
    it={'id':i,'name':i+' Name','shortName':i+' ShortName','types':[k]+(['noFlea'] if R.random()<.1 else []),'categories':c,'width':p.get('Width',1),'height':p.get('Height',1),'weight':round(R.uniform(.03,.5),3),'iconLink':f'https://assets.tarkov.dev/{i}-icon.webp','image512pxLink':f'https://assets.tarkov.dev/{i}-512.webp','lastLowPrice':pr,'avg24hPrice':pr,'minLevelForFlea':20,'conflictingItems':p.get('ConflictingItems') or [],'conflictingSlotIds':[],'conflictingCategories':[],'velocity':0}
    it['buyFromTrader']=[] if R.random()<.25 else [{'trader':R.choice(T),'price':int(pr*.8),'priceRUB':int(pr*.8),'currency':'RUB','minTraderLevel':R.randint(1,4),'taskUnlock':'x' if R.random()<.12 else None,'buyLimit':5}]
    w,e,r=None,None,0
    if k=='gun':
        it['weight']=.75 if i==m4p['_encyclopedia'] else round(R.uniform(.7,2.5),2)
        rv=119 if i==m4p['_encyclopedia'] else R.randint(70,400);cal=None
        ch=[s for s in p.get('Chambers') or []];am=ch[0]['_props']['filters'][0]['Filter'] if ch else []
        it['properties']={'propertiesType':'ItemPropertiesWeapon','caliber':'Caliber556x45NATO' if i==m4p['_encyclopedia'] else 'Caliber'+((D[am[0]]['_name'].split('_')+['outro'])[1] if am and am[0] in D else 'outro'),'ergonomics':48 if i==m4p['_encyclopedia'] else R.randint(20,60),'recoilVertical':rv,'recoilHorizontal':342 if rv==119 else rv*3,'fireRate':800,'centerOfImpact':.01,'fireModes':['single','fullauto'],'sightingRange':100,'defaultPreset':None,'defaultAmmo':am[0] if am else None,'allowedAmmo':am,'slots':slots(p)}
    elif k=='ammo':
        it['weight']=.012;it['properties']={'propertiesType':'ItemPropertiesAmmo','caliber':'x','damage':R.randint(30,90),'penetrationPower':R.randint(10,60),'initialSpeed':922 if i=='54527a984bdc2d4e668b4567' else R.randint(300,950),'recoilModifier':0,'accuracyModifier':0}
    else:
        bon=cat in('stock','foregrip','pistol-grip','handguard');e=R.randint(-4,10) if bon else R.randint(-8,2);r=-R.randint(0,24)/100 if cat in('stock','silencer','flashhider','barrel') else 0
        if i in ids_real:it['weight'],e,r=ids_real[i]
        pt='ItemPropertiesMagazine' if 'magazine' in cat else 'ItemPropertiesBarrel' if cat=='barrel' else 'ItemPropertiesScope' if cat in('reflex-sight','compact-reflex-sight','assault-scope','scope','special-scope','ironsight') else 'ItemPropertiesWeaponMod'
        it['properties']={'propertiesType':pt,'ergonomics':e,'recoilModifier':r,'accuracyModifier':.05 if i=='5d4406a8a4b9361e4f6eb8b7' else 0,'slots':slots(p)}
        if pt=='ItemPropertiesMagazine':
            m=re.search(r'(\d+)-round|(\d+)[- ]?rnd',en[i+' Name']);it['properties']['capacity']=int(next(x for x in m.groups() if x)) if m else 30
        if cat=='barrel':it['properties']['centerOfImpact']=.053
        if pt=='ItemPropertiesScope':it['properties']['zoomLevels']=[[1]] if 'reflex' in cat else [[4]];it['properties']['sightingRange']=600
    items[i]=it
for q in GP.values():
    g=q.get('_encyclopedia')
    if not g or g not in items:continue
    pid=q['_id'];items[pid]={'id':pid,'name':g+' Name','shortName':g+' ShortName','types':['preset'],'categories':items[g]['categories'],'width':4,'height':2,'weight':3,'iconLink':'','image512pxLink':f'https://assets.tarkov.dev/{pid}-512.webp','lastLowPrice':90000,'avg24hPrice':91000,'buyFromTrader':[{'trader':T[2],'price':900,'priceRUB':140000,'currency':'USD','minTraderLevel':3,'taskUnlock':None}],'properties':{'propertiesType':'ItemPropertiesPreset','baseItem':g,'default':True},'containsItems':[{'item':x['_tpl'],'count':1} for x in q['_items']]}
    items[g]['properties']['defaultPreset']=pid
cats={i:{'id':i,'name':i+' Name','normalizedName':{'flash-hider':'flashhider','iron-sight':'ironsight','gasblock':'gas-block'}.get(slug(i),slug(i))} for i,v in D.items() if v['_type']=='Node'}
os.makedirs(out,exist_ok=True)
def w(n,d):json.dump(d,open(out+'/'+n.replace('/','__')+'.json','w'),separators=(',',':'))
keys=[i+s for i in items for s in(' Name',' ShortName')]
E={k:en[k] for k in keys if k in en};P={k:po[k] for k in keys if k in po}
w('regular/items',{'data':{'items':items,'itemCategories':cats}});w('pve/items',{'data':{'items':items,'itemCategories':cats}})
import copy
s=copy.deepcopy(items)
for v in s.values():
    for b in v.get('buyFromTrader') or []:b['priceRUB']=b['price']=b['priceRUB']//100
w('pvp-season/items',{'data':{'items':s,'itemCategories':cats}})
for m in('regular','pve','pvp-season'):w(m+'/items_en',{'data':E});w(m+'/items_pt',{'data':P})
print(len(items),sum('gun' in x['types'] for x in items.values()))
