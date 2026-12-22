from pathlib import Path
import hashlib,json
root=Path(__file__).resolve().parent
def load(f):return json.loads((root/f).read_text(encoding='utf-8'))
m=load('manifesto.json')
for f in m['arquivos']:
 p=root/f['arquivo'];assert p.is_file(),p
 assert hashlib.sha256(p.read_bytes()).hexdigest()==f['sha256'],p
 load(f['arquivo'])
assert len(load('paginas.json'))==191
ids=set()
for f in ['magias','classes','subclasses','talentos','invocacoes','itens_magicos','forma_selvagem','nomes_personagens']:
 for r in load(f+'.json'):
  assert r['id'] not in ids,r['id'];ids.add(r['id'])
  assert all(1<=p<=191 for p in r['fonte']['paginas_pdf'])
  assert all(p==q+1 for p,q in zip(r['fonte']['paginas_livro'],r['fonte']['paginas_pdf']))
for f,key in [('magias_por_classe','magias'),('classes','subclasses')]:
 for r in load(f+'.json'):assert set(r[key])<=ids
s=load('magias.json');assert len(s)==95
for r in s:
 assert 0<=r['nivel']<=9
 assert all(r[k] for k in ['nome','escola','descricao','tempo_conjuracao','alcance','componentes','duracao'])
print('OK: hashes, JSON, referências de páginas, IDs e campos obrigatórios de magia.')
print('Avisos de revisão semântica e OCR: consulte validacao.json.')
