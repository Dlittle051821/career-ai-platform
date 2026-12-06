"use client";

import { useEffect, useState } from "react";
import { INTRO, INTRO_STORAGE_KEY } from "@/lib/home/v4/engine";
import { startV4Engine } from "@/lib/home/v54/engine";
import { startBackdrop } from "@/lib/home/v54/backdrop";
import { startChapters, type V54ChapterController } from "@/lib/home/v54/chapters";
import { startThoughtMotion } from "@/lib/home/v54/motion";
import { startTour } from "@/lib/home/v54/tour";
import { V54_FLOW_QUERY, startFlow, type V54Flow } from "@/lib/home/v54/flow";

/**
 * NW-V5.4 — the page's motion adapter. Starts, in order:
 *   1. the approved engine (V5.4 fork: stage rule + delegated navigation only),
 *   2. the thought-card controller,
 *   3. the full-bleed backdrop (mirrors the engine's scene transitions edge to edge),
 *   4. the chapter controller — the single authority over the story's scroll position,
 *   5. the "Watch how it works" tour, which plays chapters through (4).
 * Everything is reverted on unmount.
 */
export function V54Motion({ rootId }: { rootId: string }) {
  // NW Mobile native scroll: the portrait stage (phones, portrait tablets) gets ordinary sections instead of the
  // cinematic story. Crossing between the two (rotation, window resize) restarts the controllers.
  const [modeEpoch, setModeEpoch] = useState(0);
  useEffect(() => {
    const root = document.getElementById(rootId);
    if (!root) return;
    const params = new URLSearchParams(window.location.search);
    const capture = params.has("nw4-capture");
    if (params.get("type") === "b") root.dataset.v54Type = "b";

    let introSeen = false;
    try {
      introSeen = window.sessionStorage.getItem(INTRO_STORAGE_KEY) === "1";
    } catch {
      /* storage unavailable: the intro plays */
    }
    const portrait = window.matchMedia(V54_FLOW_QUERY);
    const onMode = () => setModeEpoch((n) => n + 1);
    portrait.addEventListener("change", onMode);
    if (portrait.matches && !capture) {
      root.dataset.v54Flow = "";
      let flow: V54Flow | null = null;
      const stopFlowEngine = startV4Engine(root, { capture, navigate: (scene) => flow?.go(scene) });
      const stopFlowMotion = startThoughtMotion(root, { capture });
      flow = startFlow(root);
      root.dataset.v54Ready = "true";
      return () => {
        portrait.removeEventListener("change", onMode);
        flow?.stop();
        stopFlowMotion();
        stopFlowEngine();
        delete root.dataset.v54Flow;
        delete root.dataset.v54Ready;
      };
    }
    let chapters: V54ChapterController | null = null;
    const stopEngine = startV4Engine(root, {
      capture,
      navigate: (scene, how) => void chapters?.goTo(scene, how),
    });
    const stopMotion = startThoughtMotion(root, { capture });
    const stopBackdrop = startBackdrop(root);
    chapters = startChapters(root, { capture, readyAt: introSeen ? 0 : performance.now() + INTRO.holdScroll });
    const stopTour = startTour(root, chapters);
    root.dataset.v54Ready = "true";
    return () => {
      stopTour();
      chapters?.stop();
      stopBackdrop();
      stopMotion();
      stopEngine();
      portrait.removeEventListener("change", onMode);
      delete root.dataset.v54Ready;
    };
  }, [rootId, modeEpoch]);
  return null;
}
