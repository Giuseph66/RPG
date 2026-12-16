from PIL import Image, ImageDraw, ImageFilter
import math, random, subprocess
from pathlib import Path
root=Path(__file__).resolve().parent.parent
W,H=1280,720
random.seed(12)
bg=Image.new('RGB',(W,H)); d=ImageDraw.Draw(bg)
for y in range(H):
 t=y/H; d.line((0,y,W,y), fill=(int(32+50*t),int(59+48*t),int(58+29*t)))
d.ellipse((760,-130,1250,340),fill=(126,157,134))
for layer in range(3):
 for i in range(18):
  x=i*87+random.randint(-45,45); top=random.randint(20,250)+layer*35; w=70+layer*25; color=[(36,72,66),(29,62,52),(24,48,39)][layer]
  d.polygon([(x,top),(x-w,500),(x+w,500)],fill=color)
  d.rectangle((x-9,top+140,x+9,540),fill=(49,51,40))
d.polygon([(0,475),(1280,430),(1280,720),(0,720)],fill=(71,86,57))
for i in range(90):
 x=random.randrange(W); y=random.randrange(480,720); d.line((x,y,x+random.randrange(4,20),y-3),fill=(91,104,68),width=2)
bg=bg.convert('RGBA')
def asset(path,height):
 im=Image.open(path).convert('RGBA'); box=im.getbbox(); im=im.crop(box); return im.resize((round(im.width*height/im.height),height),Image.Resampling.LANCZOS)
names=['kiran','aerendir','amom','khaeron','ceelyn','bromm','iris']
chars=[asset(root/'personagens'/n/'v1.0.0/vistas/frente.png',h) for n,h in zip(names,[210,205,215,225,220,170,150])]
wolf=asset(root/'criaturas/lobo-atroz/v1.0.0/vistas/lado-esq.png',205)
output=root/'renders/teste-batalha-lobo-atroz.mp4'
cmd=['ffmpeg','-y','-loglevel','error','-f','rawvideo','-pix_fmt','rgb24','-s',f'{W}x{H}','-r','20','-i','-','-an','-c:v','libx264','-preset','veryfast','-crf','21','-pix_fmt','yuv420p','-movflags','+faststart',str(output)]
p=subprocess.Popen(cmd,stdin=subprocess.PIPE)
for f in range(180):
 t=f/20; im=bg.copy(); draw=ImageDraw.Draw(im,'RGBA')
 for i,ch in enumerate(chars):
  x=45+i*115; ground=596+(i%2)*24
  pulse=max(0,1-abs(t-(3.5+i*.31))/.42)
  dx=int(pulse*22); dy=int(abs(math.sin(t*4+i))*3+pulse*8)
  im.alpha_composite(ch,(x+dx,ground-ch.height-dy))
 # lobo aproxima, investe e recua
 x=1110-min(t/2,1)*250
 if 3.2<t<5.6: x-=115*math.sin((t-3.2)/2.4*math.pi)
 if t>6: x+=min((t-6)*85,180)
 y=625-wolf.height-abs(math.sin(t*7))*8
 im.alpha_composite(wolf,(int(x),int(y)))
 draw=ImageDraw.Draw(im,'RGBA')
 if 3.2<t<6.6:
  for j in range(3):
   phase=(t-3.2-j*.65)%1.7
   if phase<.65:
    a=phase/.65; sx=600+j*50; sy=465-j*28; ex=x+70; ey=y+70
    px=sx+(ex-sx)*a; py=sy+(ey-sy)*a-100*math.sin(a*math.pi)
    color=[(116,207,255,210),(255,210,113,220),(197,146,255,220)][j]
    draw.line((sx,sy,px,py),fill=color,width=5); draw.ellipse((px-12,py-12,px+12,py+12),fill=color)
 if 4.5<t<5.5:
  for j in range(3):
   xx=x+65+j*16; draw.line((xx,y+55,xx+35,y+5),fill=(255,231,179,220),width=5)
 p.stdin.write(im.convert('RGB').tobytes())
p.stdin.close()
if p.wait(): raise SystemExit('ffmpeg falhou')
print(output)
