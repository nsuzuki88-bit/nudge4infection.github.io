# vendor/

`bcw.html` が外部サイトに接続せずに動くよう、ライブラリ・CSS・フォントを同梱しています。各ライセンスは `licenses/` にあります。

| ファイル | 元 | ライセンス |
|---|---|---|
| react.production.min.js | react@18.3.1 (umd) | MIT |
| react-dom.production.min.js | react-dom@18.3.1 (umd) | MIT |
| babel.min.js | babel-standalone@6.26.0 | MIT |
| bcw-tailwind.css | tailwindcss@3.4.19 で生成 | MIT |
| fonts/inter-latin-*-normal.woff2 | @fontsource/inter@5 | SIL OFL 1.1 |

## bcw-tailwind.css の再生成

`bcw.html` で新しい Tailwind のクラスを使ったときは作り直してください（作り直さないと、そのクラスのスタイルが効きません）。

```sh
npx tailwindcss@3.4 --content './bcw.html,./bcw-data.js,./bcw-logic.js' -o vendor/bcw-tailwind.css --minify
```

その後、オフライン版 ZIP も作り直します：`bash tools/build-offline.sh`
