document.addEventListener('DOMContentLoaded', () => {
    const canvas = document.getElementById('wheelCanvas');
    const ctx = canvas.getContext('2d');
    const itemsInput = document.getElementById('itemsInput');
    const startButton = document.getElementById('startButton');
    const resetButton = document.getElementById('resetButton');
    const centerButton = document.getElementById('centerButton');

    // 新しい結果UI
    const topResultDisplay = document.getElementById('topResultDisplay');
    const topResultText = document.getElementById('topResultText');
    const hideItemContainer = document.getElementById('hideItemContainer');
    const hideItemBtn = document.getElementById('hideItemBtn');
    const hideItemName = document.getElementById('hideItemName');
    const clickInstructionOverlay = document.getElementById('clickInstructionOverlay');

    // 現在選択されている項目
    let selectedItem = null;

    // 状態管理
    let items = [];
    let currentRotation = 0; // 現在の回転角度（ラジアン）
    let isSpinning = false;
    let animationId = null;

    // アニメーション用変数
    let spinStartTime = 0;
    let spinDuration = 0; // 回転にかける総時間
    let spinStartRotation = 0; // 回転開始時の角度
    let spinTargetRotation = 0; // 回転目標の角度

    // 指定された5色（黄、ピンク、青、赤、緑）
    const baseColors = [
        '#f5deb3', // 黄
        '#dda0dd', // ピンク
        '#4169e1', // 青
        '#fa8072', // 赤
        '#98fb98'  // 緑
    ];
    let assignedColors = []; // 各項目に割り当てられた色

    // 色を順番に割り当て、最後と最初が被る場合は最後を赤にする
    function generateColors() {
        assignedColors = [];
        if (items.length === 0) return;

        for (let i = 0; i < items.length; i++) {
            assignedColors.push(baseColors[i % baseColors.length]);
        }

        // 追加ルール：最後の色が先頭の色（黄）と同じになる場合、最後の色を赤(#fa8072)にする
        if (items.length > 1 && assignedColors[items.length - 1] === baseColors[0]) {
            assignedColors[items.length - 1] = '#fa8072'; // 赤色
        }
    }

    // 入力から項目リストを更新
    function updateItems() {
        if (isSpinning) return;
        const text = itemsInput.value;
        items = text.split('\n').map(item => item.trim()).filter(item => item !== '');

        if (items.length === 0) {
            items = ['項目を入力'];
        }
        generateColors(); // 項目が更新されたら色も再計算
        drawWheel();
    }

    // キャンバスの中心と半径を計算
    function getGeometry() {
        const centerX = canvas.width / 2;
        const centerY = canvas.height / 2;
        // 余白を消して円周の白い帯が出ないようにする
        const radius = Math.min(centerX, centerY) - 0;
        return { centerX, centerY, radius };
    }

    // ルーレットを描画
    function drawWheel() {
        const { centerX, centerY, radius } = getGeometry();

        // キャンバスをクリア
        ctx.clearRect(0, 0, canvas.width, canvas.height);

        if (items.length === 0) return;

        const sliceAngle = (2 * Math.PI) / items.length;

        // 全体を現在の回転角だけ回す
        ctx.save();
        ctx.translate(centerX, centerY);
        ctx.rotate(currentRotation);

        for (let i = 0; i < items.length; i++) {
            const startAngle = i * sliceAngle;
            const endAngle = startAngle + sliceAngle;

            // 扇形を描画
            ctx.beginPath();
            ctx.moveTo(0, 0);
            ctx.arc(0, 0, radius, startAngle, endAngle);
            ctx.closePath();

            // 塗りつぶし
            ctx.fillStyle = assignedColors[i];
            ctx.fill();

            // 境界線を削除 (strokeを行わない)

            // テキストの描画
            ctx.save();
            ctx.rotate(startAngle + sliceAngle / 2);
            ctx.textAlign = 'right';
            ctx.textBaseline = 'middle';
            ctx.fillStyle = '#000000'; // テキストは黒
            ctx.font = '16px sans-serif'; // フォントサイズを少し小さく、標準フォントに

            // シャドウを外す（画像に近づけるため）

            const text = items[i];
            const maxTextWidth = radius - 50; // 中心ボタンに被らないように

            // 長いテキストは省略
            let displayText = text;
            if (ctx.measureText(text).width > maxTextWidth) {
                // 簡易的な省略処理
                while (ctx.measureText(displayText + '...').width > maxTextWidth && displayText.length > 0) {
                    displayText = displayText.slice(0, -1);
                }
                displayText += '...';
            }

            // 適切に配置
            ctx.fillText(displayText, radius - 20, 0);
            ctx.restore();
        }

        ctx.restore();

        // --- 中心に白い点を描画 ---
        ctx.save();
        ctx.beginPath();
        // 白い点を少し大きくする (6 -> 14)
        ctx.arc(centerX, centerY, 18, 0, 2 * Math.PI);

        // --- ランダムな影を追加 ---
        ctx.shadowColor = 'rgba(0, 0, 0, 0.5)'; // 影の色（半透明の黒）
        ctx.shadowBlur = 1; // ぼかしの強さ
        ctx.shadowOffsetX = 1; // 横方向のズレ
        ctx.shadowOffsetY = 2; // 縦方向のズレ

        ctx.fillStyle = '#ffffff';
        ctx.fill();
        ctx.closePath();
        ctx.restore();
    }

    // 当選結果を計算
    // 針は右端（0度の位置）にあると仮定。
    // ホイールは時計回りに回転する場合、現在（右端）にある項目は
    // 全体を逆に回した角度で計算できる。
    function getResult() {
        if (items.length === 0) return null;

        // currentRotationは蓄積されるため、0〜2PIの範囲に正規化
        const normalizedRotation = currentRotation % (2 * Math.PI);
        const rotationInDegrees = normalizedRotation * (180 / Math.PI);

        // 針は 0度(=360度)の位置にある。
        // ホイールがθ回転した時、0度の位置に来るセグメントは -θ の位置にあったもの。
        // セグメントは 0度から順に配置されている。

        const sliceAngle = 2 * Math.PI / items.length;

        // 基準点（右端 0度）から逆算して、どのインデックスが現在0度の位置にいるか
        let index = Math.floor((2 * Math.PI - normalizedRotation) / sliceAngle) % items.length;

        // 万が一のマイナス対応
        if (index < 0) {
            index += items.length;
        }

        return {
            text: items[index],
            color: assignedColors[index]
        };
    }
    // イージング関数 (カスタム：加速と減速を完全に半分ずつ、左右対称の動きにする)
    function customEasing(t) {
        // --- 設定値（後で自分でいじれるように変数化） ---
        // 1. 加速にかける時間の割合 (0.0 〜 1.0)
        // だんだんと加速させるために、全体の35%の時間をかけてじっくり最高速にする
        const accelTimeRatio = 0.35;

        // 2. 加速中に進む距離の割合 (0.0 〜 1.0)
        // じっくり加速するので、距離も35%くらい使って回るようにする
        const accelDistRatio = 0.35;

        // 3. カーブの鋭さ（カーブの次数）
        // 5=五次曲線(EaseQuint) にして、減速がものすごく粘る（最後ジリジリ止まる）ように変更
        const curvePower = 5;
        // ------------------------------------------------

        if (t < accelTimeRatio) {
            // ▼ 前半：加速フェーズ ▼

            // 現在の進行度 t を、加速フェーズ専用の進行度 (0.0 〜 1.0) に変換
            // 例: accelTimeRatio が 0.5 の場合、t が 0.25 なら p は 0.5 になる
            let p = t / accelTimeRatio;

            // カーブ計算: p の曲線を作る（Math.powは pを curvePower乗 するという意味）
            // そのカーブに対して accelDistRatio を掛けることで、最大でどこまで進むかを決める
            return accelDistRatio * Math.pow(p, curvePower);

        } else {
            // ▼ 後半：減速フェーズ ▼

            // 残りの時間を計算 (例: accelTimeRatio が 0.5 なら decelTimeRatio も 0.5)
            const decelTimeRatio = 1 - accelTimeRatio;

            // 残りの距離を計算 (例: accelDistRatio が 0.5 なら decelDistRatio も 0.5)
            const decelDistRatio = 1 - accelDistRatio;

            // 現在の進行度 t から加速分を引き、減速フェーズ専用の進行度 p (0.0 〜 1.0) に変換
            let p = (t - accelTimeRatio) / decelTimeRatio;

            // カーブ計算: 減速向けに反転させたカーブ (1 - (1 - p)^curvePower) を作る
            // これで「滑らかに始まり、徐々に勢いを失う」動きになる
            let curve = 1 - Math.pow(1 - p, curvePower);

            // スタート位置(accelDistRatio) から、残りの距離(decelDistRatio)ぶんをカーブに沿って進む
            return accelDistRatio + decelDistRatio * curve;
        }
    }

    // アニメーションループ（時間ベース）
    function spinLoop(timestamp) {
        if (!isSpinning) return;

        if (!spinStartTime) spinStartTime = timestamp;

        let elapsed = timestamp - spinStartTime;
        let progress = Math.min(elapsed / spinDuration, 1);

        // イージングを適用して現在の角度を計算
        let easeProgress = customEasing(progress);
        currentRotation = spinStartRotation + (spinTargetRotation - spinStartRotation) * easeProgress;

        drawWheel();

        // 停止判定
        if (progress >= 1) {
            isSpinning = false;
            cancelAnimationFrame(animationId);
            const result = getResult();
            showResult(result);
            return;
        }

        animationId = requestAnimationFrame(spinLoop);
    }

    // 回転開始
    // forcedTargetIndex が指定されている場合は、その項目が必ず当たるように回転角度を調整する（イカサマ機能）
    function startSpinning(forcedTargetIndex = null) {
        if (isSpinning || items.length <= 1) return;

        isSpinning = true;
        topResultDisplay.style.display = 'none';
        hideItemContainer.style.display = 'none';

        // 初回スピン時に「クリックして回転させる」を非表示にする
        if (clickInstructionOverlay) {
            clickInstructionOverlay.style.display = 'none';
        }

        // 回転時間 (最後をじらすため、6〜8秒ほどたっぷり時間をかける)
        spinDuration = 12000 + Math.random() * 2000;

        // 目標角度のベース計算：現在角度 + 最低回転数(5〜8周)
        spinStartRotation = currentRotation;
        let extraSpins = (7 + Math.floor(Math.random() * 4)) * 2 * Math.PI;

        if (forcedTargetIndex !== null) {
            // ▼ イカサマモード：指定された項目が必ず当たるように角度を逆算する ▼

            // 1項目の角度幅
            const sliceAngle = 2 * Math.PI / items.length;

            // 止まる位置をランダムにずらす（境界線ギリギリではなく、項目の内側 10% 〜 90% のどこか）
            // Math.random() が 0〜1。そこから0.8倍して-0.4すると「-0.4 〜 +0.4」の係数になる(-0.5が端)
            const randomOffset = (Math.random() * 0.8) - 0.4;
            const randomAngleOffset = sliceAngle * randomOffset;

            // 当たり判定の基準点（0度＝右端）から見て、指定インデックスを引くための基本角度
            // インデックス i の要素が 0度の位置に来るためには、(2π - i * sliceAngle) の角度になる必要がある
            // さらに、境界ギリギリではなく、項目の「中央」周辺に針が来るように sliceAngle/2 を引き、
            // その上で randomAngleOffset 分だけランダムにずらす
            let targetAngleForIndex = (2 * Math.PI - (forcedTargetIndex * sliceAngle) - (sliceAngle / 2) + randomAngleOffset) % (2 * Math.PI);

            // もしマイナスになったら 2π を足して正にする
            if (targetAngleForIndex < 0) {
                targetAngleForIndex += 2 * Math.PI;
            }

            // 現在の回転角度の「余り(0〜2π)」
            const currentMod = currentRotation % (2 * Math.PI);

            // 現在の余りからターゲットの角度までの差分を計算
            let diff = targetAngleForIndex - currentMod;
            if (diff <= 0) {
                // 差分がマイナスなら1周足して正の回転方向にする
                diff += 2 * Math.PI;
            }

            // 総回転角度 ＝ 現在角度 ＋ 最低回る周回数ぶんの回転(extraSpins) ＋ ターゲットまでの差分(diff)
            spinTargetRotation = currentRotation + extraSpins + diff;

        } else {
            // ▼ 通常モード：完全にランダムな追加角度 ▼
            extraSpins += Math.random() * 2 * Math.PI;
            spinTargetRotation = currentRotation + extraSpins;
        }

        spinStartTime = 0; // リセット
        animationId = requestAnimationFrame(spinLoop);
    }

    // キャンバス（ルーレット）がクリックされた時の処理（イカサマ判定）
    canvas.addEventListener('click', (event) => {
        if (isSpinning || items.length <= 1) return;

        // キャンバス上のクリック座標を取得
        const rect = canvas.getBoundingClientRect();
        // 要素の実際のサイズとキャンバスの解像度の比率を考慮（今回は width=360, height=360）
        const scaleX = canvas.width / rect.width;
        const scaleY = canvas.height / rect.height;

        const x = (event.clientX - rect.left) * scaleX;
        const y = (event.clientY - rect.top) * scaleY;

        const { centerX, centerY, radius } = getGeometry();

        // 中心からの相対座標
        const dx = x - centerX;
        const dy = y - centerY;

        // クリックした位置が円の外側なら無視
        const distance = Math.sqrt(dx * dx + dy * dy);
        if (distance > radius) return;

        // 中心ボタン（半径18 * 比率の余裕をみて約30）付近のクリックなら、通常回転にする（または無視）
        // ※ すでに centerButton が上にかぶさっているので、通常ここは呼ばれないが念のため
        if (distance < 30) return;

        // クリックした位置の角度を計算 (Math.atan2 は -π から π を返す)
        let clickAngle = Math.atan2(dy, dx);
        if (clickAngle < 0) {
            clickAngle += 2 * Math.PI; // 0 から 2π に直す
        }

        // 現在ルーレット全体が currentRotation だけ回転しているので、
        // 画面上の角度から、ルーレットが回転していない状態(0度)の相対角度を逆算する
        const currentMod = currentRotation % (2 * Math.PI);
        let relativeAngle = clickAngle - currentMod;
        if (relativeAngle < 0) {
            relativeAngle += 2 * Math.PI;
        }

        // 1項目あたりの角度
        const sliceAngle = 2 * Math.PI / items.length;

        // 相対角度から、どのインデックスの項目がクリックされたかを割り出す
        const clickedIndex = Math.floor(relativeAngle / sliceAngle) % items.length;

        // イカサマ回転スタート！
        startSpinning(clickedIndex);
    });

    // リセット
    function resetWheel() {
        if (isSpinning) return;
        currentRotation = 0;
        topResultDisplay.style.display = 'none';
        hideItemContainer.style.display = 'none';
        updateItems();
    }

    // 結果表示
    function showResult(resultItem) {
        if (!resultItem) return;
        selectedItem = resultItem.text;

        // 結果を上に表示し、背景色を選択した色に合わせる
        topResultDisplay.style.display = 'flex';
        topResultText.textContent = selectedItem;
        topResultDisplay.style.backgroundColor = resultItem.color;

        // 「隠す」ボタンを表示
        hideItemName.textContent = selectedItem;
        hideItemContainer.style.display = 'flex';
    }

    // 項目を隠す処理
    function hideSelectedItem() {
        if (!selectedItem) return;

        // テキストエリアから該当項目を削除する（最初の1件のみ）
        const lines = itemsInput.value.split('\n');
        const index = lines.findIndex(line => line.trim() === selectedItem);
        if (index > -1) {
            lines.splice(index, 1);
            itemsInput.value = lines.join('\n');
        }

        // 上部表示とボタンを隠して更新
        topResultDisplay.style.display = 'none';
        hideItemContainer.style.display = 'none';
        selectedItem = null;

        updateItems();
    }

    // イベントリスナー
    itemsInput.addEventListener('input', updateItems);
    startButton.addEventListener('click', () => startSpinning());
    centerButton.addEventListener('click', () => startSpinning());
    resetButton.addEventListener('click', resetWheel);
    hideItemBtn.addEventListener('click', hideSelectedItem);

    // 初期化
    updateItems();

    // ウィンドウリサイズ対応
    window.addEventListener('resize', () => {
        drawWheel();
    });
});
