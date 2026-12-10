/**
 * ボタンの生成。
 *
 * GitHub の UI は CSS Modules でクラス名がハッシュ化されるため、クラス名を
 * 書き写すより「既存ボタンを複製する」方が確実に見た目が揃う。
 * ツールバーは横幅がぎりぎりで、ラベル付きボタンを足すと折り返してしまうので
 * どのボタンもアイコンのみとし、拡張機能製と分かるようアクセントカラーを当てる。
 */
(() => {
  'use strict';

  const GHP = (globalThis.GHP ||= {});

  const EYE_ICON = `<svg aria-hidden="true" focusable="false" width="16" height="16" viewBox="0 0 16 16" fill="currentColor"><path d="M8 2c1.981 0 3.671.992 4.933 2.078 1.27 1.091 2.187 2.345 2.637 3.023a1.62 1.62 0 0 1 0 1.798c-.45.678-1.367 1.932-2.637 3.023C11.67 13.008 9.981 14 8 14c-1.981 0-3.671-.992-4.933-2.078C1.797 10.83.88 9.576.43 8.898a1.62 1.62 0 0 1 0-1.798c.45-.677 1.367-1.931 2.637-3.022C4.33 2.992 6.019 2 8 2M1.679 7.932a.12.12 0 0 0 0 .136c.411.622 1.241 1.75 2.366 2.717C5.176 11.758 6.527 12.5 8 12.5s2.825-.742 3.955-1.715c1.124-.967 1.954-2.096 2.366-2.717a.12.12 0 0 0 0-.136c-.412-.621-1.242-1.75-2.366-2.717C10.824 4.242 9.473 3.5 8 3.5s-2.825.742-3.955 1.715c-1.124.967-1.954 2.096-2.366 2.717M8 10a2 2 0 1 1-.001-3.999A2 2 0 0 1 8 10"></path></svg>`;

  // Primer の変数が無い環境でもフォールバック値でライト／ダーク双方に馴染む
  const ACCENT_FG = 'var(--fgColor-accent,var(--color-accent-fg,#0969da))';
  const ACCENT_BG = 'var(--bgColor-accent-muted,var(--color-accent-subtle,#ddf4ff))';
  const ACCENT_BORDER = 'var(--borderColor-accent-muted,var(--color-accent-muted,#54aeff66))';

  /** 複製元から引き継ぐと不都合な属性 */
  const CLONE_DROP_ATTRS = [
    'href',
    'download',
    'id',
    'name',
    'data-testid',
    'data-hotkey', // 元ボタンのショートカットを奪わない
    'data-analytics-event',
    'aria-describedby', // GitHub の <tool-tip> は複製されないので参照を切る
    'aria-labelledby',
    'aria-haspopup',
    'aria-expanded',
  ];

  /** ラベルのテキストだけを取り除く（空になったラッパー要素も畳む） */
  function stripLabelText(root) {
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    const textNodes = [];
    while (walker.nextNode()) {
      if (walker.currentNode.nodeValue.trim()) textNodes.push(walker.currentNode);
    }
    for (const node of textNodes) {
      const parent = node.parentElement;
      node.remove();
      // ラベル専用の <span> が空殻で残ると余白がずれるので取り除く
      if (parent && parent !== root && !parent.children.length && !parent.textContent.trim()) {
        parent.remove();
      }
    }
  }

  /**
   * 中の svg を目のアイコンに差し替え、ラベルを落としてアイコンのみにする。
   * 元の DOM 構造（padding を持つラッパー等）はできるだけ壊さない。
   */
  function makeIconOnly(btn) {
    const svg = btn.querySelector('svg');
    const holder = document.createElement('span');
    holder.innerHTML = EYE_ICON;
    const icon = holder.firstChild;
    if (svg && svg.getAttribute('class')) icon.setAttribute('class', svg.getAttribute('class'));

    if (svg) {
      svg.replaceWith(icon);
      stripLabelText(btn);
    } else {
      btn.textContent = '';
      btn.appendChild(icon);
    }
    return btn;
  }

  /** 複製したボタンを、拡張機能のボタンとして仕立て直す */
  function sanitizeClone(btn) {
    for (const attr of CLONE_DROP_ATTRS) btn.removeAttribute(attr);

    const label = `HTML プレビュー（${GHP.EXT_NAME} が追加したボタン）`;
    btn.id = GHP.BTN_ID;
    btn.setAttribute('role', 'button');
    btn.setAttribute('tabindex', '0');
    btn.setAttribute('aria-label', label);
    btn.title = label;
    btn.style.cursor = 'pointer';
    // 純正ボタンの複製なので、色だけ変えて拡張機能製と分かるようにする
    btn.style.color = ACCENT_FG;
    return btn;
  }

  /**
   * ツールバー内のアイコンのみのボタン（コピー / ダウンロード / 編集 等）。
   * 複製すれば幅も余白も既存 UI とぴったり揃う。
   */
  function findIconOnlyButtons(rawAnchor) {
    // Raw ボタンから数階層上まで遡ってツールバー全体を得る
    let toolbar = rawAnchor.parentElement;
    for (let i = 0; i < 4 && toolbar; i++) {
      if (toolbar.querySelectorAll('a,button').length >= 3) break;
      toolbar = toolbar.parentElement;
    }
    if (!toolbar) return [];

    return Array.from(toolbar.querySelectorAll('a,button')).filter((el) => {
      if (el === rawAnchor || el.id === GHP.BTN_ID) return false;
      if (el.getAttribute('aria-haspopup')) return false; // ドロップダウンの ▾ は除外
      if (!el.querySelector('svg')) return false;
      return !el.textContent.trim(); // ラベル付きは対象外
    });
  }

  GHP.buttons = {
    /**
     * ファイル表示ページ用のボタン。
     * @returns {{btn: HTMLElement, reference: HTMLElement}} reference の直後に挿入する
     */
    createForBlobPage(rawAnchor) {
      const iconButtons = findIconOnlyButtons(rawAnchor);
      if (iconButtons.length) {
        // 見た目は先頭のボタンから借り、位置はアイコン群の末尾（▾ の手前）にする
        const btn = makeIconOnly(sanitizeClone(iconButtons[0].cloneNode(true)));
        return { btn, reference: iconButtons[iconButtons.length - 1] };
      }

      // アイコンボタンが無ければ Raw ボタンを複製して中身をアイコンだけにする
      const btn = makeIconOnly(sanitizeClone(rawAnchor.cloneNode(true)));

      // 親が flex + gap なら余白は親のレイアウトに任せる
      const parentStyle = rawAnchor.parentElement
        ? getComputedStyle(rawAnchor.parentElement)
        : null;
      const hasGap =
        parentStyle && parentStyle.display.includes('flex') && parseFloat(parentStyle.gap) > 0;
      if (!hasGap) btn.style.marginLeft = '8px';

      return { btn, reference: rawAnchor };
    },

    /**
     * 差分ページ用のボタン。複製元が無いので Primer の CSS 変数で自前に組む。
     * @param {boolean} compact ファイルツリーの行に置く小さい版か
     */
    createForDiff(path, compact = false) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = GHP.DIFF_BTN_CLASS;
      btn.dataset.ghpPath = path;
      btn.setAttribute('aria-label', `${path} を HTML プレビュー表示（${GHP.EXT_NAME}）`);
      btn.title = `HTML プレビュー\n${path}\n\n${GHP.EXT_NAME} が追加したボタンです`;
      btn.innerHTML = EYE_ICON;
      btn.style.cssText = [
        'display:inline-flex',
        'align-items:center',
        'justify-content:center',
        compact ? 'height:20px' : 'height:28px',
        compact ? 'width:20px' : 'width:28px',
        'padding:0',
        compact ? 'margin:0 2px 0 6px' : 'margin-left:8px',
        'border-radius:6px',
        'white-space:nowrap',
        'flex:none',
        'cursor:pointer',
        `color:${ACCENT_FG}`,
        `background:${ACCENT_BG}`,
        `border:1px solid ${ACCENT_BORDER}`,
      ].join(';');
      return btn;
    },

    /** クリックとキーボード操作を同じ扱いにする */
    bindActivate(btn, targetsFactory) {
      const activate = (event) => {
        event.preventDefault();
        event.stopPropagation();
        GHP.openPreview(targetsFactory);
      };
      btn.addEventListener('click', activate);
      btn.addEventListener('keydown', (event) => {
        if (event.key === 'Enter' || event.key === ' ') activate(event);
      });
    },
  };
})();
