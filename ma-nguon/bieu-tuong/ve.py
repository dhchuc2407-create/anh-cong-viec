# Tạo biểu tượng từ hình vẽ: python3 ve.py, rồi chụp bằng Chrome (xem README)
import random
def pine(x,y,h,c,l):
    w=h*.42; o=f'<path d="M{x-h*.035} {y-h*.1}h{h*.07}v{h*.14}h{-h*.07}z" fill="#3A2A2A"/>'
    for i,(a,b,k) in enumerate(((.42,.0,1),(.7,.27,.78),(1,.52,.54))):
        o+=f'<path d="M{x} {y-h*a}L{x+w*k/1.0*.5+h*.03} {y-h*b-h*.06}Q{x} {y-h*b+h*.0} {x-w*k*.5-h*.03} {y-h*b-h*.06}z" fill="{c}"/><path d="M{x} {y-h*a}L{x+w*k*.5+h*.03} {y-h*b-h*.06}Q{x+w*k*.25} {y-h*b-h*.025} {x+w*.04} {y-h*b-h*.03}z" fill="{l}"/>'
    return o
defs='''<defs><linearGradient id="s" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#1F63E6"/><stop offset=".38" stop-color="#58A6FF"/><stop offset=".6" stop-color="#FFD9A8"/></linearGradient>
<radialGradient id="g"><stop offset="0" stop-color="#FFF1C9" stop-opacity=".95"/><stop offset="1" stop-color="#FFD08A" stop-opacity="0"/></radialGradient>
<radialGradient id="u" cx=".4" cy=".35"><stop offset="0" stop-color="#FFF8DE"/><stop offset="1" stop-color="#FFB03B"/></radialGradient>
<linearGradient id="m" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#3C62C4"/><stop offset="1" stop-color="#6E9BE8"/></linearGradient>
<linearGradient id="w" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#FFD9A8"/><stop offset=".3" stop-color="#6DB4F5"/><stop offset="1" stop-color="#1C57CB"/></linearGradient></defs>'''
scene='''<path fill="url(#s)" d="M-130-130h772v772h-772z"/><circle cx="336" cy="200" r="120" fill="url(#g)"/><circle cx="336" cy="200" r="42" fill="url(#u)"/>
<path fill="#A9C6F5" d="M-130 320L-40 250 30 296 96 236 170 300 300 262 372 214 446 276 520 232 642 310V360H-130z"/>
<path fill="url(#m)" d="M-130 350L-20 290 60 322 206 138 292 246 330 220 430 326 540 288 642 350V372H-130z"/>
<path fill="#fff" d="M206 138L166 189l20-6 13 17 15-15 18 14 9-10z"/><path fill="#2A4BA6" opacity=".55" d="M206 138L60 322l-30 40h112l34-70-8-34 26-40z"/><path fill="#DCE9FF" d="M206 138l-40 51 20-6 10 12z"/>
<path fill="url(#w)" d="M-130 350h772v292h-772z"/><g fill="#FFE7BF" opacity=".85"><rect x="290" y="362" width="92" height="7" rx="3.5"/><rect x="306" y="380" width="60" height="6" rx="3"/><rect x="318" y="397" width="38" height="5" rx="2.5"/></g>
<path fill="#2E8B57" d="M-130 372C-20 330 70 338 150 362c50 15 70 26 44 38C110 436 40 470-10 642h-120z"/><path fill="#1C6B45" d="M642 372c-90-6-160 12-214 36-60 26-120 62-190 86-100 34-220 40-368 148h772z"/><path fill="#2F9A5F" d="M642 372c-90-6-160 12-214 36-34 15-68 32-104 50 90-34 190-52 318-42z"/>'''
trees=pine(118,392,112,'#14573B','#2B8A5B')+pine(70,404,84,'#175F40','#309463')+pine(162,384,66,'#1A6846','#36A06C')+pine(402,452,100,'#0F4A32','#237A50')+pine(448,440,72,'#125539','#2B8A5B')
br='<g fill="none" stroke="#0B2A6B" stroke-opacity=".22" stroke-width="26" stroke-linecap="round" stroke-linejoin="round" transform="translate(0 5)">%s</g><g fill="none" stroke="#fff" stroke-width="25" stroke-linecap="round" stroke-linejoin="round">%s</g>'
p='<path d="M74 152v-36q0-42 42-42h36M360 74h36q42 0 42 42v36M438 360v36q0 42-42 42h-36M152 438h-36q-42 0-42-42v-36"/>'
b=br%(p,p)
svg=lambda vb,body:f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="{vb}">{defs}{body}</svg>'
open('icon.svg','w').write(svg('0 0 512 512',scene+trees+b))
# Android: nền tràn viền (108dp, phần nhìn thấy 72dp ở giữa), khung ngắm thu nhỏ để không bị cắt góc
open('nen.svg','w').write(svg('-128 -128 768 768',scene+trees)); open('khung.svg','w').write(svg('-128 -128 768 768',f'<g transform="translate(256 256) scale(.8) translate(-256 -256)">{b}</g>'))
