import { StateMachineEngine } from "./core/StateMachineEngine";
import { OcrService, OCREntry, OCRFindResult } from "./core/OcrService";
export class TaskHelper {
  private readonly engine: StateMachineEngine;
  private readonly ocrService = new OcrService();

  constructor() {
    this.engine = new StateMachineEngine({
      name: "hongguo",
      initialState: this.initialState(),
      reducer: (state, action) => this.reducer(state, action),
      tick: () => this.pollOnce(),
      tickIntervalMs: 5000,
      onStart: () => {
        toastLog("开始运行 自动翻页工具");
        auto.waitFor();
      },
      logger: (state) => this.logState(state),
    });
  }
  private logState(s: any) {
    console.log("task helper: ", s);
  }

  private get state$() {
    return this.engine.state$;
  }

  start() {
    this.engine.start();
  }

  private dispatch(action: any) {
    this.engine.dispatch(action);
  }
  private initialState() {
    return {
      page: "UNKNOWN",
      overlay: "NONE",
      subPage: "NONE",
      currentTaskId: null,
      finishedTaskRuns: {},
      awaitingTaskReturn: false,
      busy: false,
      retryCount: 0,
      lostCount: 0,
      timestamp: Date.now(),
    };
  }

  private reducer(state: any, action: any) {
    switch (action.type) {
      case "PAGE_DETECTED":
        return {
          ...state,
          page: action.page,
          overlay: action.overlay,
          subPage: action.subPage,
          timestamp: Date.now(),
        };
      case "TASK_STARTED":
        return {
          ...state,
          currentTaskId: action.taskId,
          busy: true,
          awaitingTaskReturn: false,
          lostCount: 0,
          timestamp: Date.now(),
        };
      case "TASK_FINISHED": {
        const currentTaskId = state.currentTaskId;
        if (!currentTaskId) {
          return {
            ...state,
            busy: false,
            awaitingTaskReturn: false,
            timestamp: Date.now(),
          };
        }
        const prev = state.finishedTaskRuns[currentTaskId] || 0;
        return {
          ...state,
          finishedTaskRuns: {
            ...state.finishedTaskRuns,
            [currentTaskId]: prev + 1,
          },
          currentTaskId: null,
          busy: false,
          awaitingTaskReturn: false,
          lostCount: 0,
          timestamp: Date.now(),
        };
      }
      case "TASK_ABORT":
        return {
          ...state,
          currentTaskId: null,
          busy: false,
          awaitingTaskReturn: false,
          timestamp: Date.now(),
        };
      case "SET_AWAITING_RETURN":
        return {
          ...state,
          awaitingTaskReturn: action.value,
          timestamp: Date.now(),
        };
      case "SET_BUSY":
        return { ...state, busy: action.value, timestamp: Date.now() };
      case "INC_RETRY":
        return {
          ...state,
          retryCount: state.retryCount + 1,
          timestamp: Date.now(),
        };
      case "INC_LOST":
        return {
          ...state,
          lostCount: state.lostCount + 1,
          timestamp: Date.now(),
        };
      case "RESET_LOST":
        return { ...state, lostCount: 0, timestamp: Date.now() };
      default:
        return state;
    }
  }

  private pollOnce() {
    this.ocrService.beginTick();
    try {
      this.handleTick();
    } finally {
      this.ocrService.endTick();
    }
  }

  private handleTick() {
    const state = this.state$.getValue();
    console.log("handleTick", state);

    // if (state.page !== "AD_VIDEO") {
    //   this.adPageEnterTs = 0;
    //   this.adLastBlindTapTs = 0;
    //   this.adConfirmBlindTapTs = 0;
    // }

    // if (state.overlay !== "NONE") {
    //   return;
    // }

    // if (state.awaitingTaskReturn && (state.page === "TASK_PANEL" || state.page === "TASK_LIST")) {
    //   this.dispatch({ type: "TASK_FINISHED" });
    //   return;
    // }

    // switch (state.page) {
    //   case "TASK_HOME":
    //     if (this.handleUnsupportedPage(state)) {
    //       return;
    //     }
    //     if (state.subPage === "MAIN_HOME") {
    //       this.openEarnCoinFromHome();
    //     } else {
    //       this.dispatch({ type: "INC_LOST" });
    //     }
    //     return;
    //   case "TASK_PANEL":
    //     this.handleTaskPanel();
    //     return;
    //   case "TASK_LIST":
    //     this.runTaskDispatcher(state);
    //     return;
    //   case "AD_VIDEO":
    //     this.handleAdPage();
    //     return;
    //   case "UNKNOWN":
    //   default:
    //     this.dispatch({ type: "INC_LOST" });
    //     this.tryFallbackIfNeeded();
    //     return;
    // }
  }
}
