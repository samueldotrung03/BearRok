import { useEffect, useRef, type ReactNode } from 'react';
import './scene.css';

type SceneProps = {
  /**
   * The scene itself: a video, a canvas or an image. Leave empty for the default soft daylight
   * gradient. A video should be muted, playsInline, compressed and carry a poster image.
   */
  children?: ReactNode;
  /** Softens the scene behind long text. */
  scrim?: boolean;
};

const REDUCED_MOTION = '(prefers-reduced-motion: reduce)';

/**
 * The cinematic daylight layer behind the glass, fixed behind the page. From back to front:
 * the scene, one warm light from the upper left, film grain and an optional scrim. It drifts
 * slowly, stops on a still frame under reduced motion, and never takes clicks or focus.
 * Which scene to show is a design decision for the atelier skill.
 */
export function Scene({ children, scrim = false }: SceneProps) {
  const stage = useRef<HTMLDivElement>(null);

  // Under reduced motion, pause any video and show its poster; resume when motion is allowed.
  useEffect(() => {
    const root = stage.current;
    if (!root || typeof window.matchMedia !== 'function') return;
    const query = window.matchMedia(REDUCED_MOTION);
    const apply = () => {
      for (const video of root.querySelectorAll('video')) {
        if (query.matches) {
          video.pause();
          video.removeAttribute('autoplay');
          video.load(); // back to the poster frame
        } else if (video.paused) {
          void video.play().catch(() => {});
        }
      }
    };
    apply();
    query.addEventListener('change', apply);
    return () => query.removeEventListener('change', apply);
  }, [children]);

  return (
    <div className="scene" aria-hidden="true" data-scene="">
      <div className="scene-stage" ref={stage}>
        {children}
      </div>
      <div className="scene-light" />
      <div className="scene-grain" />
      {scrim ? <div className="scene-scrim" /> : null}
    </div>
  );
}
