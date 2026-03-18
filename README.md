# kanachi-rhythm-game

GitHub Pages でそのまま公開できる、HTML / CSS / JavaScript だけで作ったシンプルな3レーン音ゲーです。  
デフォルトでは `data/notes.json` のサンプル譜面で遊べて、任意の音源ファイルを選ぶと曲名表示と再生対象を差し替えられます。
同梱している `audio/SUPER STAR.mp3` を初期トラックとしてそのまま使えます。

## 概要

- 3レーン構成のブラウザ音ゲー
- キーボード `A / S / D` とスマホのタップ操作に対応
- `Perfect / Good / Miss` 判定、スコア、コンボ、精度、最大コンボを表示
- 曲終了後にリザルト画面を表示
- `localStorage` でベストスコアを保存
- GitHub Pages で相対パスのまま動作
- Web Audio API の `decodeAudioData` で mp3 / wav を解析
- 波形キャンバス、簡易BPM推定、仮ビートマーカーを表示
- ヒット時の視覚エフェクトと、素材なしで鳴らせる簡易ヒットSEを搭載

## ファイル構成

```text
kanachi-rhythm-game/
  index.html
  style.css
  script.js
  audio/
  data/
    notes.json
  img/
```

## 遊び方

1. `START` を押してゲーム開始
2. ノーツが判定ラインに来たら入力
3. PCは `A / S / D`、スマホは画面下の各レーンをタップ
4. `RETRY` で同じ設定のまま再挑戦
5. 解析パネルの `GENERATE DRAFT` で仮譜面を生成すると、そのままプレイできます
6. デフォルト曲 `SUPER STAR` ではプリセット譜面を選んで切り替えできます。必要なら `APPLY PRESET` でも再適用できます

判定の目安:

- Perfect: 約 `±90ms`
- Good: 約 `±180ms`
- Miss: それ以外

## GitHub Pagesでの公開方法

1. GitHub にリポジトリを作成する
2. このプロジェクト一式をリポジトリ直下へ配置する
3. `main` ブランチへ push する
4. GitHub の `Settings > Pages` を開く
5. `Build and deployment` で `Deploy from a branch` を選ぶ
6. Branch に `main`、Folder に `/ (root)` を指定して保存
7. 数分待つと GitHub Pages URL で公開される

## 音源差し替え方法

- 画面の `TRACK FILE` から `mp3` などの音声ファイルを選択します
- 選択したファイル名が曲名表示に反映されます
- 音源未設定でもデモ譜面でプレイできます
- 本番公開時に固定の音源を同梱したい場合は `audio/` に配置し、`script.js` で初期読み込み先を指定してください

## 音声解析と下書き

- 音源を読み込むと `decodeAudioData` で波形解析を行います
- 解析結果から簡易BPMを推定して UI に表示します
- 推定した拍間隔から仮のビートマーカーを波形上に描画します
- このビート列は `draftChart` 構造で保持しているため、将来的に `notes.json` 書き出しへつなげやすい設計です
- 完全自動譜面ではなく、手で調整しやすい半自動の下書きを優先しています
- `GENERATE DRAFT` でビート列から仮譜面を作成し、`RESTORE CHART` で元の譜面に戻せます
- 仮譜面生成では、拍だけでなく音のピークとセクションの強さも見て配置を変えるため、単純な等間隔よりリズム寄りの下書きになります
- デフォルト曲 `SUPER STAR` には、あらかじめ複数の譜面プリセットを用意してあり、選択して切り替えられます

## notes.json の書き方

`data/notes.json` は配列形式で、各ノーツに `time` と `lane` を持たせます。

```json
[
  { "time": 1.2, "lane": 0 },
  { "time": 1.8, "lane": 1 },
  { "time": 2.5, "lane": 2 }
]
```

- `time`: ノーツが判定される秒数
- `lane`: レーン番号
- `0 = 左`
- `1 = 中央`
- `2 = 右`

## 今後の拡張例

- 複数譜面 / 難易度切り替え
- ジャケット画像表示
- スコアシェア
- 演出追加
- 楽曲ごとのメタデータ管理
