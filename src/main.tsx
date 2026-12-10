import React, { useEffect, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import {
  ArrowUpRight,
  ArrowUp,
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  Play,
  Pause,
  Volume2,
  VolumeX,
  Trophy,
  Maximize,
  RotateCcw,
  House,
  X,
  ChevronRight,
  Camera,
  Shield,
  Magnet,
  Timer,
  Zap,
  Cpu,
  MoveUpRight,
} from "lucide-react";
import { Game, type Direction, type Power } from "./game";
import { Arena, themes } from "./scene";
import { Synth } from "./audio";
import { defaults, parseSaved, type Run, type Saved } from "./storage";
import "./style.css";

function load(fallback = defaults): Saved {
  try {
    return parseSaved(localStorage.getItem("cybersnake-v1"), fallback);
  } catch {
    return fallback;
  }
}
const views = ["等距视角", "追尾视角", "俯瞰视角"];
const powerNames: Record<Power, string> = {
  shield: "能量护盾",
  slow: "时空减速",
  magnet: "磁力吸附",
};
const powerIcons = { shield: Shield, slow: Timer, magnet: Magnet };
const clock = (n: number) =>
  `${Math.floor(n / 60)
    .toString()
    .padStart(2, "0")}:${Math.floor(n % 60)
    .toString()
    .padStart(2, "0")}`;
function App() {
  const [saved, setSaved] = useState<Saved>(load);
  const savedRef = useRef(saved);
  savedRef.current = saved;
  const [game] = useState(() => new Game());
  const [synth] = useState(() => new Synth());
  const [, paint] = useState(0);
  const [history, setHistory] = useState(false);
  const [help, setHelp] = useState(false);
  const [error, setError] = useState("");
  const [storageError, setStorageError] = useState(false);
  const [notice, setNotice] = useState("");
  const noticeTimer = useRef(0);
  const host = useRef<HTMLDivElement>(null);
  const arena = useRef<Arena | undefined>(undefined);
  const oldBest = useRef(saved.best);
  const touch = useRef<{ id: number; x: number; y: number } | undefined>(
    undefined,
  );
  const save = (patch: Partial<Saved> | ((s: Saved) => Partial<Saved>)) => {
    // Read at the write boundary: another tab may have saved a newer run.
    const latest = load(savedRef.current);
    const next = {
      ...latest,
      ...(typeof patch === "function" ? patch(latest) : patch),
    };
    try {
      localStorage.setItem("cybersnake-v1", JSON.stringify(next));
    } catch {
      setStorageError(true);
    }
    savedRef.current = next;
    setSaved(next);
  };
  const start = () => {
    window.scrollTo(0, 0);
    oldBest.current = savedRef.current.best;
    game.reset();
    arena.current?.resetEffects();
    touch.current = undefined;
    setHistory(false);
    setHelp(false);
    setNotice("");
    try {
      synth.unlock();
    } catch {
      /* Audio is optional. */
    }
    paint((n) => n + 1);
  };
  const menu = () => {
    game.reset("menu");
    arena.current?.resetEffects();
    touch.current = undefined;
    setNotice("");
    paint((n) => n + 1);
  };
  const cycleView = () => save({ view: (savedRef.current.view + 1) % 3 });
  useEffect(() => {
    synth.muted = saved.muted;
    arena.current?.setTheme(saved.theme);
    if (arena.current) arena.current.view = saved.view;
  }, [saved, synth]);
  useEffect(() => {
    if (!host.current) return;
    let scene: Arena;
    try {
      scene = new Arena(host.current);
      arena.current = scene;
      scene.setTheme(savedRef.current.theme);
      scene.view = savedRef.current.view;
    } catch {
      setError("无法启动 3D 渲染，请开启浏览器硬件加速后重试。");
      return;
    }
    let raf = 0,
      last = performance.now(),
      uiTime = 0,
      total = 0;
    const tick = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      total += dt;
      game.update(dt);
      for (const event of game.events.splice(0)) {
        synth.play(event.type, game.combo);
        if (
          event.type === "eat" ||
          event.type === "die" ||
          event.type === "shield"
        )
          scene.burst(event.point, event.type === "die");
        if (event.type === "eat" && game.score > savedRef.current.best)
          save((s) => ({ best: Math.max(s.best, game.score) }));
        if (event.type === "die") {
          game.snake
            .filter((_, i) => i % 3 === 0)
            .forEach((p) => scene.burst(p, true));
          const run: Run = {
            score: game.score,
            length: game.snake.length,
            combo: game.maxCombo,
            duration: game.elapsed,
            date: new Date().toLocaleDateString("zh-CN"),
          };
          save((s) => ({
            best: Math.max(s.best, game.score),
            runs: [run, ...s.runs].slice(0, 10),
          }));
        }
        if (event.type === "power" || event.type === "shield") {
          setNotice(
            event.type === "shield"
              ? "护盾已抵挡撞击"
              : `${powerNames[event.kind as Power]}已激活`,
          );
          noticeTimer.current = total + 2.5;
        }
      }
      if (noticeTimer.current && total > noticeTimer.current) {
        setNotice("");
        noticeTimer.current = 0;
      }
      scene.render(game, dt, total);
      uiTime += dt;
      if (uiTime > 0.09) {
        paint((n) => n + 1);
        uiTime = 0;
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    // Read-only diagnostics: browser tests can plan real keyboard input without changing play state.
    Object.defineProperty(window, "cyberSnakeSnapshot", {
      configurable: true,
      value: () =>
        JSON.parse(
          JSON.stringify({
            phase: game.phase,
            endReason: game.endReason,
            mode: game.mode,
            snake: game.snake,
            dir: game.dir,
            food: game.food,
            pickups: game.pickups,
            effects: game.effects,
            score: game.score,
            combo: game.combo,
            elapsed: game.elapsed,
            fuel: game.fuel,
            boost: game.turbo,
            interval: game.interval,
            demo: {
              snake: scene.demo.snake,
              food: scene.demo.food,
              eaten: scene.demo.eaten,
            },
            theme: savedRef.current.theme,
            view: savedRef.current.view,
            muted: savedRef.current.muted,
          }),
        ),
    });
    return () => {
      cancelAnimationFrame(raf);
      scene.dispose();
      arena.current = undefined;
      delete (window as unknown as Record<string, unknown>).cyberSnakeSnapshot;
    };
  }, [game, synth]);
  const actions = useRef({
    start,
    cycleView,
    save,
    dialogOpen: history || help,
  });
  actions.current = { start, cycleView, save, dialogOpen: history || help };
  useEffect(() => {
    const dirs: Record<string, Direction> = {
      ArrowUp: "up",
      w: "up",
      W: "up",
      ArrowDown: "down",
      s: "down",
      S: "down",
      ArrowLeft: "left",
      a: "left",
      A: "left",
      ArrowRight: "right",
      d: "right",
      D: "right",
    };
    const key = (e: KeyboardEvent) => {
      if (actions.current.dialogOpen) {
        if (e.key === "Escape") {
          e.preventDefault();
          setHistory(false);
          setHelp(false);
        }
        return;
      }
      const element = e.target as HTMLElement;
      if (element.tagName === "SELECT" || element.tagName === "INPUT") return;
      if (dirs[e.key]) {
        e.preventDefault();
        game.turn(dirs[e.key]);
        return;
      }
      if (
        [" ", "Enter", "Escape", "p", "P", "c", "C", "m", "M"].includes(e.key)
      ) {
        if ((e.key === "Enter" || e.key === " ") && element.closest("button"))
          return;
        e.preventDefault();
        if (e.repeat) return;
        if (
          (e.key === " " || e.key === "Enter") &&
          (game.phase === "menu" || game.phase === "over")
        )
          actions.current.start();
        else if (e.key === " " && game.phase === "playing") {
          game.boost = true;
          synth.play("boost");
        } else if (["p", "P", "Escape"].includes(e.key)) game.togglePause();
        else if (e.key.toLowerCase() === "c") actions.current.cycleView();
        else if (e.key.toLowerCase() === "m")
          actions.current.save({ muted: !savedRef.current.muted });
        paint((n) => n + 1);
      }
    };
    const up = (e: KeyboardEvent) => {
      if (e.key === " ") game.boost = false;
    };
    const blur = () => {
      if (game.phase === "playing") {
        game.togglePause();
        paint((n) => n + 1);
      }
      game.boost = false;
    };
    const visibility = () => {
      if (document.hidden) blur();
    };
    window.addEventListener("keydown", key);
    window.addEventListener("keyup", up);
    window.addEventListener("blur", blur);
    document.addEventListener("visibilitychange", visibility);
    return () => {
      window.removeEventListener("keydown", key);
      window.removeEventListener("keyup", up);
      window.removeEventListener("blur", blur);
      document.removeEventListener("visibilitychange", visibility);
    };
  }, [game, synth]);
  const playing = game.phase === "playing" || game.phase === "paused";
  const theme = themes[saved.theme];
  return (
    <main
      className={`app ${game.phase === "menu" ? "is-menu" : "in-game"}`}
      style={
        {
          "--accent": theme.color,
          "--secondary": theme.secondary,
          "--food": theme.food,
        } as React.CSSProperties
      }
    >
      <div className="ambient" />
      <header className="header">
        <button
          className="brand"
          onClick={() => {
            if (game.phase === "playing") game.togglePause();
            else if (game.phase === "over") menu();
          }}
          aria-label="CyberSnake"
        >
          <span className="brand-mark">
            <svg viewBox="0 0 28 28">
              <path d="M24 6H7v8h14v8H4" />
            </svg>
          </span>
          <span>
            CYBER<span className="brand-light">SNAKE</span>
            <sup>3D</sup>
          </span>
        </button>
        <div className="header-center">
          <span className="live-dot" /> SYSTEM ONLINE{" "}
          <span className="separator">/</span> ARCADE_001
        </div>
        <div className="header-actions">
          <button
            className="icon-button"
            aria-label="历史记录"
            onClick={() => {
              if (game.phase === "playing") game.togglePause();
              setHistory(true);
            }}
          >
            <Trophy size={18} />
          </button>
          <button
            className="icon-button"
            aria-label={saved.muted ? "开启声音" : "静音"}
            title="声音 · M"
            onClick={() => {
              try {
                synth.unlock();
              } catch {}
              save({ muted: !saved.muted });
            }}
          >
            {saved.muted ? <VolumeX size={18} /> : <Volume2 size={18} />}
          </button>
          <button
            className="icon-button fullscreen"
            aria-label="全屏"
            onClick={() => {
              if (document.fullscreenElement)
                void document.exitFullscreen().catch(() => {});
              else
                void document.documentElement
                  .requestFullscreen?.()
                  .catch(() => {});
            }}
          >
            <Maximize size={17} />
          </button>
        </div>
      </header>
      <div
        className="scene-shell"
        onTouchStart={(e) => {
          if (touch.current) return;
          const finger = e.changedTouches[0];
          touch.current = {
            id: finger.identifier,
            x: finger.clientX,
            y: finger.clientY,
          };
        }}
        onTouchEnd={(e) => {
          if (!touch.current) return;
          const finger = Array.from(e.changedTouches).find(
            (finger) => finger.identifier === touch.current?.id,
          );
          if (!finger) return;
          const dx = finger.clientX - touch.current.x,
            dy = finger.clientY - touch.current.y;
          if (Math.max(Math.abs(dx), Math.abs(dy)) > 20)
            game.turn(
              Math.abs(dx) > Math.abs(dy)
                ? dx > 0
                  ? "right"
                  : "left"
                : dy > 0
                  ? "down"
                  : "up",
            );
          touch.current = undefined;
        }}
        onTouchCancel={() => {
          touch.current = undefined;
        }}
      >
        <div ref={host} className="scene" />
        {error && (
          <div className="renderer-error" role="alert">
            {error}
            <button onClick={() => location.reload()}>重新加载</button>
          </div>
        )}
      </div>
      {game.phase === "menu" ? (
        <>
          <section className="title-panel">
            <div className="eyebrow">
              <span className="small-line" /> THE NEXT DIMENSION OF A CLASSIC
            </div>
            <h1>
              CYBER
              <br />
              <span>SNAKE</span>
              <b>3D</b>
              <i>贪吃蛇，进入下一维度。</i>
            </h1>
            <p className="intro">
              经典的本能，全新的维度。
              <br />
              穿行霓虹网格，吞噬能量，突破你的极限。
            </p>
            <div className="mode-label">
              <span>
                选择模式 <small>GAME MODE</small>
              </span>
              <span>01 / 02</span>
            </div>
            <div className="mode-select" role="group" aria-label="游戏模式">
              <button
                aria-pressed={game.mode === "classic"}
                className={game.mode === "classic" ? "selected" : ""}
                onClick={() => {
                  game.mode = "classic";
                  paint((n) => n + 1);
                }}
              >
                <span className="mode-icon">
                  <Cpu size={20} />
                </span>
                <strong>经典模式</strong>
                <small>碰撞即结束</small>
                <span className="radio" />
              </button>
              <button
                aria-pressed={game.mode === "portal"}
                className={game.mode === "portal" ? "selected" : ""}
                onClick={() => {
                  game.mode = "portal";
                  paint((n) => n + 1);
                }}
              >
                <span className="mode-icon">
                  <MoveUpRight size={20} />
                </span>
                <strong>穿墙模式</strong>
                <small>边界不是终点</small>
                <span className="radio" />
              </button>
            </div>
            <button className="start-button" onClick={start} disabled={!!error}>
              <Play size={18} fill="currentColor" />
              <span>
                开始游戏 <small>LET’S PLAY</small>
              </span>
              <ArrowUpRight size={22} />
            </button>
            <div className="start-hint">
              按 <kbd>Enter</kbd> 开始 <span>·</span> 无需下载，即刻开玩
            </div>
            <div className="personal-best">
              <Trophy size={17} />
              <span>个人最高纪录</span>
              <strong>{saved.best.toString().padStart(4, "0")}</strong>
              <span className="pts">PTS</span>
              <button
                aria-label="查看历史记录"
                onClick={() => setHistory(true)}
              >
                <ChevronRight size={16} />
              </button>
            </div>
          </section>
          <div className="arena-caption">
            <span className="live-dot" /> LIVE ARENA <small>20 × 20 GRID</small>
          </div>
          <div className="scene-note">
            <span>01</span>
            <div>
              FOLLOW THE ENERGY<small>吞噬能量核心 · 让每一次转向都算数</small>
            </div>
            <span className="note-line" />
          </div>
        </>
      ) : (
        <>
          <section className="hud" aria-label="游戏状态">
            <div>
              <small>当前得分 / SCORE</small>
              <strong data-testid="score">
                {game.score.toString().padStart(4, "0")}
              </strong>
            </div>
            <span className="hud-divider" />
            <div className="best-stat">
              <small>最高纪录 / BEST</small>
              <strong>
                {Math.max(saved.best, game.score).toString().padStart(4, "0")}
              </strong>
            </div>
            <div className={`combo ${game.combo > 1 ? "active" : ""}`}>
              <Zap size={18} />
              <strong>×{game.combo}</strong>
              <small>COMBO</small>
              <div
                style={{
                  width: `${Math.max(0, 1 - (game.elapsed - game.lastEat) / 5) * 100}%`,
                }}
              />
            </div>
          </section>
          <div className="play-actions">
            <button className="utility-button" onClick={cycleView}>
              <Camera size={15} />
              {views[saved.view]}
              <kbd>C</kbd>
            </button>
            <button
              className="icon-button"
              aria-label={game.phase === "paused" ? "继续游戏" : "暂停游戏"}
              onClick={() => {
                game.togglePause();
                paint((n) => n + 1);
              }}
            >
              {game.phase === "paused" ? (
                <Play size={18} />
              ) : (
                <Pause size={18} />
              )}
            </button>
          </div>
          <div className="run-stats">
            <span>
              LENGTH <b>{game.snake.length.toString().padStart(2, "0")}</b>
            </span>
            <span>
              TIME <b>{clock(game.elapsed)}</b>
            </span>
            <span>{game.mode === "classic" ? "CLASSIC" : "PORTAL"} MODE</span>
          </div>
          <div className="power-hud">
            {(Object.keys(game.effects) as Power[])
              .filter((p) => game.effects[p] > 0)
              .map((p) => {
                const Icon = powerIcons[p];
                return (
                  <div className="power-status" key={p}>
                    <Icon size={17} />
                    <span>{powerNames[p]}</span>
                    <b>{game.effects[p].toFixed(1)}s</b>
                    <i
                      style={{
                        width: `${(game.effects[p] / (p === "shield" ? 18 : 8)) * 100}%`,
                      }}
                    />
                  </div>
                );
              })}
          </div>
          <div className={`boost-meter ${game.turbo ? "boosting" : ""}`}>
            <Zap size={15} />
            <span>
              涡轮加速 <small>HOLD SPACE</small>
            </span>
            <div>
              <i style={{ width: `${game.fuel}%` }} />
            </div>
          </div>
          {notice && (
            <div className="notice" role="status">
              {notice}
            </div>
          )}
          {playing && (
            <div className="touch-controls">
              <div className="dpad">
                <button aria-label="向上" onPointerDown={() => game.turn("up")}>
                  <ArrowUp />
                </button>
                <button
                  aria-label="向左"
                  onPointerDown={() => game.turn("left")}
                >
                  <ArrowLeft />
                </button>
                <button
                  aria-label="向下"
                  onPointerDown={() => game.turn("down")}
                >
                  <ArrowDown />
                </button>
                <button
                  aria-label="向右"
                  onPointerDown={() => game.turn("right")}
                >
                  <ArrowRight />
                </button>
              </div>
              <button
                className="touch-boost"
                aria-label="加速"
                onPointerDown={(e) => {
                  e.currentTarget.setPointerCapture(e.pointerId);
                  game.boost = true;
                  synth.play("boost");
                }}
                onPointerUp={() => (game.boost = false)}
                onPointerCancel={() => (game.boost = false)}
              >
                <Zap />
                BOOST
              </button>
            </div>
          )}
        </>
      )}
      <aside className="theme-picker">
        <div>
          <span>视觉主题</span>
          <small>MAKE IT YOURS</small>
        </div>
        <div className="theme-options">
          {themes.map((t, i) => (
            <button
              key={t.name}
              aria-label={t.name}
              aria-pressed={saved.theme === i}
              title={t.name}
              className={saved.theme === i ? "chosen" : ""}
              style={{ "--swatch": t.color } as React.CSSProperties}
              onClick={() => save({ theme: i })}
            >
              <i />
            </button>
          ))}
        </div>
        <span className="theme-name">{theme.en}</span>
      </aside>
      <footer className="footer">
        <div className="control-guide">
          <span>
            <kbd>W A S D</kbd>
            <span>/</span>
            <kbd>↑ ← ↓ →</kbd> 移动
          </span>
          <span>
            <kbd>Space</kbd> 加速
          </span>
          <span>
            <kbd>C</kbd> 视角
          </span>
          <span>
            <kbd>P / Esc</kbd> 暂停
          </span>
        </div>
        <button
          onClick={() => {
            if (game.phase === "playing") game.togglePause();
            setHelp(true);
          }}
        >
          操作指南 <ArrowUpRight size={13} />
        </button>
        <span className="footer-end">STAY SHARP. KEEP GROWING.</span>
      </footer>
      {storageError && (
        <div className="storage-warning">
          本地存储不可用，本次纪录不会保存。
        </div>
      )}
      {game.phase === "paused" && !help && !history && (
        <div className="overlay">
          <section className="dialog pause-dialog">
            <span className="dialog-icon">
              <Pause />
            </span>
            <div className="eyebrow">TAKE A BREATHER</div>
            <h2>暂停，蓄势待发。</h2>
            <p>你的下一次转向，由你决定。</p>
            <button
              className="start-button"
              autoFocus
              onClick={() => {
                game.togglePause();
                paint((n) => n + 1);
              }}
            >
              <Play size={18} />
              <span>继续游戏</span>
              <kbd>P / Esc</kbd>
            </button>
            <button className="text-button" onClick={menu}>
              <House size={15} /> 返回主菜单
            </button>
            <button className="text-button" onClick={() => setHelp(true)}>
              操作指南 <ArrowUpRight size={15} />
            </button>
          </section>
        </div>
      )}
      {game.phase === "over" && (
        <div className="overlay game-over">
          <section className="dialog result-dialog">
            <div className="eyebrow">
              {game.score > oldBest.current
                ? "NEW PERSONAL BEST"
                : "CONNECTION LOST"}
            </div>
            <h2>
              {game.score > oldBest.current
                ? "新纪录，已诞生。"
                : "本次旅程，已结束。"}
            </h2>
            <div className="result-score">
              <strong>{game.score.toString().padStart(4, "0")}</strong>
              <span>FINAL SCORE</span>
            </div>
            <p className="result-cause">
              {game.endReason === "wall"
                ? "撞墙"
                : game.endReason === "self"
                  ? "撞到自身"
                  : "棋盘已填满"}
            </p>
            <div className="result-stats">
              <div>
                <small>最大长度</small>
                <strong>{game.snake.length}</strong>
              </div>
              <div>
                <small>最高连击</small>
                <strong>×{game.maxCombo}</strong>
              </div>
              <div>
                <small>存活时长</small>
                <strong>{clock(game.elapsed)}</strong>
              </div>
            </div>
            <button className="start-button" onClick={start}>
              <RotateCcw size={18} />
              <span>
                再来一局 <small>PLAY AGAIN</small>
              </span>
              <kbd>Enter / Space</kbd>
            </button>
            <button className="text-button" onClick={menu}>
              <House size={15} /> 返回主菜单
            </button>
          </section>
        </div>
      )}
      {(history || help) && (
        <div className="overlay">
          <section
            className="dialog info-dialog"
            role="dialog"
            aria-modal="true"
            aria-label={history ? "历史记录" : "操作指南"}
            onKeyDown={(e) => {
              if (e.key !== "Tab") return;
              const buttons =
                e.currentTarget.querySelectorAll<HTMLButtonElement>(
                  "button:not([disabled])",
                );
              const first = buttons[0];
              const last = buttons[buttons.length - 1];
              if (e.shiftKey && document.activeElement === first) {
                e.preventDefault();
                last?.focus();
              } else if (!e.shiftKey && document.activeElement === last) {
                e.preventDefault();
                first?.focus();
              }
            }}
          >
            <button
              className="close icon-button"
              autoFocus
              aria-label="关闭"
              onClick={() => {
                setHistory(false);
                setHelp(false);
              }}
            >
              <X size={20} />
            </button>
            <div className="eyebrow">
              {history ? "YOUR LEGACY" : "THE PLAYBOOK"}
            </div>
            <h2>{history ? "每一局，都算数。" : "简单上手，无限可能。"}</h2>
            {history ? (
              <>
                <div className="history-best">
                  <Trophy />
                  <span>个人最高纪录</span>
                  <strong>{saved.best}</strong>
                </div>
                {saved.runs.length ? (
                  <div className="history-list">
                    {saved.runs.map((r, i) => (
                      <div key={i}>
                        <span>{r.date}</span>
                        <strong>{r.score} PTS</strong>
                        <span>长度 {r.length}</span>
                        <span>{clock(r.duration)}</span>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="empty-history">
                    还没有冒险记录。开始你的第一局吧。
                  </p>
                )}
              </>
            ) : (
              <div className="help-content">
                <p>
                  <b>移动</b> 使用方向键 /
                  WASD，或在手机上滑动、点击方向键。方向始终对应棋盘，追尾视角也一样。
                </p>
                <p>
                  <b>生存</b>{" "}
                  不要撞到自己。经典模式下也要避开边界；穿墙模式可以从另一侧穿出。
                </p>
                <p>
                  <b>连击</b> 能量核心 +10 分，黄金球 +50 分。5
                  秒内连续拾取可叠加到 ×4 倍率。
                </p>
                <p>
                  <b>道具</b> 蓝色护盾抵挡一次撞击；紫色减速持续 8
                  秒；青色磁力吸附周围 3 格的食物。
                </p>
                <p>
                  <b>加速与视角</b> 按住 Space 消耗涡轮能量；松开自动恢复。C
                  切换三种视角，M 静音，P / Esc 暂停。
                </p>
              </div>
            )}
            <button
              className="text-button"
              onClick={() => {
                setHistory(false);
                setHelp(false);
              }}
            >
              知道了 <ArrowRight size={15} />
            </button>
          </section>
        </div>
      )}
    </main>
  );
}
createRoot(document.getElementById("root")!).render(<App />);
