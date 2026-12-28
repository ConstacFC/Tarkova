#!/usr/bin/env python3
"""Junta os arquivos de src/ e vendor/ em um unico montador-de-kits.html."""
import pathlib
VERSAO = 'v0.2.0'
R = pathlib.Path(__file__).parent
le = lambda p: (R / p).read_text(encoding='utf-8')
js = [le('vendor/three.min.js'), le('vendor/lz-string.min.js'), f"const VERSAO='{VERSAO}';", le('src/motor.js'), le('src/formas.js'), le('src/tres_d.js'), le('src/textos.js'), le('src/ajuda.js'), le('src/app.js')]
seguro = lambda s: s.replace('</script', '<\\/script')
html = ('<!DOCTYPE html>\n<html lang="pt-BR">\n<head>\n<meta charset="utf-8">\n<meta name="viewport" content="width=device-width,initial-scale=1">\n<title>Montador de Kits</title>\n<style>\n' + le('src/estilo.css') + '</style>\n</head>\n<body>\n<header></header>\n<main></main>\n<div id="avisos" aria-live="polite"></div>\n' + ''.join(f'<script>\n{seguro(j)}\n</script>\n' for j in js) + '</body>\n</html>\n')
(R / 'montador-de-kits.html').write_text(html, encoding='utf-8')
print(VERSAO, round(len(html.encode()) / 1024), 'KB')
