# Como remontar a dublagem em PT-BR • referência V5

O usuário aprovou o som da V5 de Batalha do Dragão Escarlate. Preserve esse MP4 como referência. Abaixo há um método para outras cenas e, ao fim, o registro técnico desta montagem. Os tempos e ganhos pertencem a esta versão.

## O que ouvir antes de alterar

Caminhos relativos a `animação/`. Use a pasta `renders/batalha-dragao-escarlate/` para comparar `batalha-dragao-escarlate-v4-elevenlabs.mp4` com `v5-vozes/batalha-dragao-escarlate-v5.mp4`. Em `v5-vozes/direcao.md` estão as fontes e intenções das 40 falas. As sugestões de regravação ali são opcionais. A aprovação posterior do usuário vale para a V5 como está.

- **Vozes de referência ouvidas na V5** — Roger (Aerendir), Liam (Amom), Chris com grave leve (Bromm), Laura (Ceelyn), Jessica (Iris), Adam (Khaeron), Bill (Kiran) e Callum (dragão), com inserções de gravações locais anteriores.
- **Proposta futura** — `v5-vozes/elenco-proposto.json` sugere Yuri, Carla, Flavio Francisco e Borges para Bromm, Ceelyn, Khaeron e Kiran. Essas substituições não foram gravadas na V5. Will é narrador ocasional, ausente nesta batalha. Não substitua as tomadas aprovadas ao carregar um perfil.
- **Custo** — houve geração prévia de material pela ElevenLabs. A edição V4 → V5 custou zero créditos adicionais porque só leu arquivos existentes. Não requer ler `.env`, consultar saldo ou chamar TTS. Uma fala inédita sem gravação exige outra solução.

## Método para o próximo agente

1. Ouça o filme inteiro em contexto. Marque tempo, personagem, palavra e problema. Compare com a fala seca no mesmo trecho. Se a consoante já some no WAV, procure outra tomada. Se só some no filme, trate a trilha, o efeito ou o eco. Sem acesso auditivo, declare essa limitação. Transcrição, frequência e duração ajudam a localizar erros, mas não avaliam sotaque, emoção ou continuidade.
2. Relacione os IDs de `vozes/falas.json` à linha do tempo do vídeo certo. Na V4 foi `linha-do-tempo-falas-eleven.json` (3.573 quadros de áudio a 24 fps), diferente da linha padrão. Ouça `vozes/falas-eleven/`, `vozes/teste-eleven/` e `vozes/falas/`. Confira o texto, a ficha e a direção. Mantenha a fala inteira do mesmo intérprete quando possível.
3. Selecione pelo ouvido. Recorte em silêncio ou respiração, com margens nas consoantes. Ajuste tempo e altura separadamente. Se precisar unir duas fontes, iguale presença e volume, preserve a pausa e ouça a emenda com a fala anterior e a seguinte. Desfaça trocas que mudem a identidade ou esvaziem a emoção.
4. Refaça música e efeitos sem diálogo usando a mesma cena, semente e tempos. Misture uma única faixa de voz. Atenue o fundo antes da primeira sílaba e devolva-o gradualmente após a última. Compare com volume de reprodução semelhante. Preserve distância entre sussurro, conversa e grito.
5. Exporte em arquivo novo. Se a imagem continuar válida, copie o vídeo e substitua o áudio. Confira no MP4 final as entradas e saídas, boca, legendas, pausas, gritos, ruídos e último quadro. A V5 conservou a animação de boca da V4. Se a troca deslocar a articulação visível, recalcule o envelope e a sincronização antes de renderizar novamente.
6. Registre por ID a fonte real, corte, tempo, altura, ganho, deslocamento e pendências. Preserve originais e identifique separadamente as propostas futuras. Não gere tudo de novo para corrigir uma palavra.

## Pontos de comparação da V5

| Tempo aproximado | IDs | Decisão de montagem |
|---|---|---|
| 00:17–00:31 | gua1, mar1, kir1 | “Respirem” local + pausa de 340 ms + “Ele também sangra” da audição de Bill. “Marcado” local. “Minha vez” da audição, com NH brasileiro. |
| 00:40–00:45 | amo2, bro1 | Manter Liam nos dois lados da pausa de “Errou”. A troca de uma palavra mudou a voz. Usar Chris da audição levemente mais grave para a piada do urso. |
| 00:50–01:00 | kha1, kha2 | “Bruxaria” local + 450 ms + restante da V4. Recuperar o sarcasmo de Adam na audição. |
| 01:02–01:10 | iri1, iri3 | Recortar a audição de Jessica para ouvir o BR de “Brilha” e a virada entre dúvida e comemoração. |
| 01:19–01:31 | med1, cur0, cur3 | Liam da audição junto ao monge. “Engole” local e Chris da mesma audição usada em bro1. |
| 01:48–02:03 | esp1, tod1, est1 | Laura da audição em “Desculpa, gente”. Preservar a força de Liam em “Todo mundo”. Preferir dicção local em “Volta a dormir”. |
| 02:09–02:13 | mas1, mas2 | “Corram” da audição de Adam, com R forte. “Minhas asas” local, com NH e Z. |
| Seis falas do dragão | que1, voo1, fad1, nov2, era1, fim1 | Callum com altura ×0,946 e reverberação controlada. Sem somar o filtro antigo do dragão. |

Escute especialmente as emendas em gua1 e kha1. Em est1 e mas2 a clareza veio com perda de intensidade. São compromissos da versão aprovada, não pedidos de alteração.

## Registro técnico da montagem aprovada

Execute somente se houver pedido de remontagem, a partir de `animação/cenas/batalha-dragao-escarlate/`. A V5 usou Python com NumPy e SciPy, FFmpeg com Rubber Band e um diretório temporário novo. Confira que o `som.py` da cena ainda normaliza a base antes da seção de dublagem. Se tiver mudado, adapte a extração preservando essa separação. Não use o áudio completo do MP4 como fundo, pois ele já contém as falas.

**Base estéreo.** A montagem usou o trecho inicial de `som.py` até a normalização de `mix`, substituiu a convolução de `duck` por `fftconvolve` e guardou a resposta da sala `ir`. Equivalente com corte pelo marcador da seção, para evitar depender do número da linha:

```bash
D=$(mktemp -d) || exit 1
{
  sed '/^# .*dublagem (vozes\/falas/,$d; s/duck = np.convolve/duck = fftconvolve/' som.py
  echo "np.save('$D/base.npy',mix.astype('f')); np.save('$D/ir.npy',ir.astype('f'))"
} | OPENBLAS_NUM_THREADS=1 python - base falas-eleven
```

**Cortes e mixagem.** Salve o bloco abaixo como `$D/mix.py`. É a cópia do script efetivamente usado. Em `take`, o prefixo `@` seleciona o WAV local anterior, o nome com hífen seleciona o MP3 da audição e o ID simples seleciona o WAV da V4. Início, fim, pausas e deslocamentos em segundos. Os demais IDs continuam na V4. O aviso de duração de med1 foi revisado por escuta e a entrada foi antecipada em 110 ms.

- Voz mono a 44,1 kHz, passa-altas de 68 Hz, compressão 2:1 e presença de +1,3 dB em 3 kHz. Pequenos fades em cada corte e normalização RMS antes do ganho por fala.
- Fundo a 0,46, multiplicado durante o diálogo por 0,32 ou 0,25 no dragão. Antecipação de 150 ms e retorno em 320 ms. Em sobreposição prevalece a maior atenuação.
- Envio à sala de 0,047 nos heróis e 0,165 no dragão. Saturação suave na soma. Os números são fatores lineares, salvo indicação em dB.

```python
import json,subprocess as sp,numpy as np
from scipy.signal import fftconvolve
from scipy.io.wavfile import write
from pathlib import Path
D=Path(__file__).parent
S=44100
lt=json.load(open("linha-do-tempo-falas-eleven.json"))
bg=np.load(D/'base.npy')
ir=np.load(D/'ir.npy')
N=len(bg)
vox=np.zeros_like(bg)
wet=vox.copy()
duck=np.ones(N,dtype='f')
def take(id,start=0,end=None,tempo=1,pitch=1):
    p='vozes/'+('teste-eleven/'+id+'.mp3' if '-' in id else ('falas/'+id[1:] if id.startswith('@') else 'falas-eleven/'+id)+'.wav')
    fx=['highpass=f=68','atrim=start='+str(start)+('' if end==None else ':end='+str(end)),'asetpts=PTS-STARTPTS']
    if tempo!=1 or pitch!=1:fx+=['rubberband=tempo=%s:pitch=%s:formant=shifted'%(tempo,pitch)]
    fx+=['acompressor=threshold=-17dB:ratio=2:attack=6:release=80','equalizer=f=3000:t=q:w=1:g=1.3']
    b=sp.check_output(['ffmpeg','-v','error','-i',p,'-af',','.join(fx),'-ac','1','-ar',str(S),'-f','f32le','-'])
    x=np.frombuffer(b,'<f4').copy()
    x[:160]*=np.linspace(0,1,160); x[-360:]*=np.linspace(1,0,360)
    return x/np.sqrt(np.mean(x*x))
def join(a,gap,b):return np.r_[a,np.zeros(int(S*gap)),b]
def cut(k):
    if k=='gua1':return join(take('@gua1',0,.82,.94,1.09),.34,take('kiran-bill',1.30,2.59,.96))
    if k=='kir1':return take('kiran-bill',2.91,None,.92)
    if k=='mar1':return take('@mar1',tempo=.93,pitch=1.06)
    if k=='amo2':return join(take(k,0,1.59,1.07,.945),.13,take(k,1.69))
    if k=='cur3':return take('bromm-chris-um-pouco',2.52,None,.91)
    if k=='bro1':return take('bromm-chris-um-pouco',0,2.29,.928)
    if k=='kha1':return join(take('@kha1',0,.83,.84,.98),.45,take(k,1.53,None,1.055))
    if k=='kha2':return take('khaeron-adam',0,2.78,.93)
    if k=='iri1':return take('iris-jessica',.875,2.68)
    if k=='iri3':return take('iris-jessica',2.79)
    if k=='med1':return take('amom-liam',2.36,None,.97)
    if k=='cur0':return take('@cur0',tempo=.925,pitch=1.035)
    if k=='esp1':return take('ceelyn-laura',3.87,None,.95)
    if k=='mas1':return take('khaeron-adam',2.86,None,.96)
    if k=='tod1':return take(k,tempo=1.025,pitch=1.035)
    if k=='est1':return take('@est1',tempo=.92,pitch=1.025)
    if k=='mas2':return take('@mas2',tempo=.87,pitch=.94)
    return take(k,pitch=.946 if k in ('que1','voo1','fad1','nov2','era1','fim1') else 1)
gains=dict(cam2=.67,ros1=.86,kir1=.96,mar1=.88,amo1=1.09,amo2=.94,bro1=.94,kha2=.91,fad1=1.18,ins1=1.16,med1=.96,med2=1.04,cur1=.95,cur3=.94,cur2=.89,fog1=1.12,sur2=.84,esp1=.86,est1=1.08,tod1=1.09,mas1=1.14,mas2=1.08,fug1=.82,fim1=1.07)
for f in lt['falas']:
    k=f['id']; dr=f['quem'].startswith('dragao')
    x=cut(k); t=f['t']+dict(iri1=.11,mas1=.12,kir1=.09,med1=-.11,est1=.03,mas2=.14,cur0=.05).get(k,0)
    i=round(S*t);j=i+len(x)
    if len(x)/S>f['dur']+.11:print(k,t,len(x)/S)
    pan={'aerendir':-.12,'ceelyn':-.09,'iris':.13,'amom':.08,'bromm':-.07}.get(f['quem'],0)
    y=x[:,None]*np.array([1-pan,1+pan])*(.14 if dr else .118)*gains.get(k,1)
    vox[i:j]+=y;wet[i:j]+=y*(.165 if dr else .047)
    a=i-int(.15*S);b=min(N,j+int(.32*S))
    duck[a:b]=np.minimum(duck[a:b],np.interp(np.arange(a,b),[a,i,j,b],[1,.25 if dr else .32,.25 if dr else .32,1]))
for h in range(2):vox[:,h]+=fftconvolve(wet[:,h],ir[:,h])[:N]
total=vox+bg*(duck[:,None]*.46)
total[-int(S*1.2):]*=np.linspace(1,0,int(S*1.2))[:,None]
total[:2000]*=np.linspace(0,1,2000)[:,None]
write(D/'mix.wav',S,(np.tanh(total*1.2)*29900).astype('int16'))
```

**Entrega.** Na mesma sessão, defina `SAIDA` como caminho de um MP4 novo. Confira duração e quadros contra o original. Na V5, 3.572 quadros de vídeo, 1920 × 1080, 24 fps e áudio de 148,875 s. A diferença de um quadro entre a linha de áudio e a imagem já existia no original.

```bash
ORIGINAL=../../renders/batalha-dragao-escarlate/batalha-dragao-escarlate-v4-elevenlabs.mp4
OPENBLAS_NUM_THREADS=1 python "$D/mix.py" &&
ffmpeg -v error -n -i "$ORIGINAL" -i "$D/mix.wav" -map 0:v:0 -map 1:a:0 \
  -c:v copy -c:a aac -b:a 256k -metadata:s:a:0 language=por -movflags +faststart "${SAIDA:?defina um MP4 novo}"
ffprobe -v error -show_entries stream=codec_name,width,height,duration,nb_frames -of compact "$SAIDA"
```

A receita depende dos arquivos de origem daquela versão. Se algum tiver sido substituído, compare com a V5 aprovada antes de declarar a reprodução equivalente.
