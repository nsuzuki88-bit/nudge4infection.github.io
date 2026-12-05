# tests/vendor

E2E テスト用に React / ReactDOM / babel-standalone をローカルに置くディレクトリ（git 管理外）。
CDN（unpkg）に届かない環境でも `tests/e2e/harness.js` が CDN の URL をここのファイルへ差し替えて読み込む。

## 再作成

```sh
mkdir -p /tmp/n4i-vend && cd /tmp/n4i-vend
npm pack babel-standalone@6 react@18 react-dom@18
for f in *.tgz; do d=x-${f%.tgz}; mkdir -p $d && tar xzf $f -C $d; done
cd <repo root>
mkdir -p tests/vendor/babel-standalone tests/vendor/react/umd tests/vendor/react-dom/umd
cp /tmp/n4i-vend/x-babel-standalone-*/package/babel.min.js tests/vendor/babel-standalone/
cp /tmp/n4i-vend/x-react-18*/package/umd/react.production.min.js tests/vendor/react/umd/
cp /tmp/n4i-vend/x-react-dom-*/package/umd/react-dom.production.min.js tests/vendor/react-dom/umd/
```

期待する配置：

- `tests/vendor/babel-standalone/babel.min.js`
- `tests/vendor/react/umd/react.production.min.js`
- `tests/vendor/react-dom/umd/react-dom.production.min.js`
