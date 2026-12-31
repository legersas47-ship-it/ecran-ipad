#!/usr/bin/env python3
"""Fabrique ../espace.css : les couleurs orange et brunes de l'appli, passées en bleu nuit pour le thème de la soirée.
À relancer si le style de index.html ou de dessin/claude.css change : python3 -I couleurs.py"""
import colorsys, os, re
ICI = os.path.dirname(os.path.abspath(__file__)); RACINE = os.path.join(ICI, '..', '..')
page = open(os.path.join(RACINE, 'index.html'), encoding='utf-8').read()
css = page[page.index('<style>') + 7:page.index('</style>')] + open(os.path.join(RACINE, 'dessin', 'claude.css'), encoding='utf-8').read()
css = re.sub(r'/\*.*?\*/', '', css, flags=re.S)

def bleu(r, g, b):
    h, l, s = colorsys.rgb_to_hls(r / 255, g / 255, b / 255); d = h * 360
    if not (8 <= d <= 48) or s < 0.04: return r, g, b
    if l < 0.35: h2, s2, l2 = 226, min(0.62, s + 0.12), l * 1.05          # bruns : bleu nuit
    elif l > 0.72: h2, s2, l2 = 205, min(0.75, s), min(0.97, l + 0.03)    # crèmes : blanc glacé
    elif s < 0.45: h2, s2, l2 = 215, 0.42, l + 0.06                       # textes discrets
    else: h2, s2, l2 = 190 + (30 - min(30, d)) * 2.6, 0.95, l * 0.96      # oranges : cyan à bleu vif
    return tuple(round(x * 255) for x in colorsys.hls_to_rgb(h2 / 360, min(1, l2), s2))

def couleur(m):
    t = m.group(0)
    if t[0] == '#':
        x = t[1:]; x = ''.join(c * 2 for c in x) if len(x) == 3 else x
        return '#%02x%02x%02x' % bleu(*(int(x[i:i + 2], 16) for i in (0, 2, 4)))
    v = [p.strip() for p in t[t.index('(') + 1:-1].split(',')]
    c = '%d,%d,%d' % bleu(*(int(p) for p in v[:3]))
    return 'rgba(%s,%s)' % (c, v[3]) if len(v) > 3 else 'rgb(%s)' % c

LIT = re.compile(r'#[0-9a-fA-F]{6}\b|#[0-9a-fA-F]{3}\b|rgba?\([^)]*\)')
def regles(texte):
    i = 0
    while True:
        j = texte.find('{', i)
        if j < 0: return
        sel, n, k = texte[i:j].strip(), 1, j + 1
        while n: n += {'{': 1, '}': -1}.get(texte[k], 0); k += 1
        yield sel, texte[j + 1:k - 1]; i = k

sortie = []
for sel, corps in regles(css):
    if sel.startswith('@') or sel == 'button': continue
    decl = [d.strip() for d in re.split(r';(?![^(]*\))', corps) if ':' in d]
    # toutes les déclarations de couleur, même inchangées : le préfixe change l'ordre de priorité
    garde = [LIT.sub(couleur, d) for d in decl if re.match(r'(color|background(-color|-image)?|border[a-z-]*|box-shadow|text-shadow|fill)\s*:', d) and (LIT.search(d) or re.search(r'none|transparent', d)) and 'radius' not in d.split(':')[0]]
    if garde:
        s = ', '.join('html.espace' + (' ' + p.strip() if not p.strip().startswith('html') else '') for p in sel.split(','))
        sortie.append(s + ' { ' + '; '.join(garde) + '; }')
open(os.path.join(ICI, '..', 'espace.css'), 'w', encoding='utf-8').write('/* Fabriqué par source/couleurs.py, ne pas modifier à la main */\n' + '\n'.join(sortie) + '\n')
print(len(sortie), 'règles')
