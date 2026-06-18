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
      handleEffects: (state) => this.handleEffects(state),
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
      this.detectAndDispatchPage();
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

  private detectAndDispatchPage() {
    const needPageUp = this.ocrService.ocrContains(["上滑继续观看短剧"], { matchMode: "all" });
    if (needPageUp) {
      const page = "AD_OVER";
      this.dispatch({ type: "PAGE_DETECTED", page });
    }
    this.dispatch({ type: "PAGE_DETECTED", page: "UNKNOWN" });
  }
  // private detectAndDispatchPage() {
  //   const activity = String(currentActivity() || "");

  //   let page: DouyinPage = "UNKNOWN";
  //   let subPage: DouyinSubPage = "OTHER";
  //   let overlay: DouyinOverlay = "NONE";

  //   const inSplitPacketTaskPage = this.ocrService.ocrContains(
  //     DOUYIN_UI_LEXICON.splitPacketTaskPageKeywords,
  //     { matchMode: "all" }
  //   );

  //   const hasLotteryMask = this.ocrService.ocrContains(DOUYIN_UI_LEXICON.lotteryMaskKeywords, {
  //     matchMode: "all",
  //   });
  //   const hasFlipCardAction = this.ocrService.ocrContains(DOUYIN_UI_LEXICON.flipCardActionKeywords);
  //   const hasFlipCardTitle = this.ocrService.ocrContains(
  //     DOUYIN_UI_LEXICON.flipCardMaskTitleKeywords
  //   );
  //   const hasSignInMask = this.ocrService.ocrContains(DOUYIN_UI_LEXICON.signInMaskKeywords);
  //   const hasSignInRewardMask = this.ocrService.ocrContains(
  //     DOUYIN_UI_LEXICON.signInRewardMaskKeywords
  //   );
  //   const hasCouponMask = this.ocrService.ocrContains(DOUYIN_UI_LEXICON.couponMaskKeywords, {
  //     matchMode: "all",
  //   });
  //   const hasAdConfirmMask = this.ocrService.ocrContains(DOUYIN_UI_LEXICON.adConfirmKeywords);

  //   const hasLuckyStrikeExclusiveBoundsMask = this.ocrService.ocrContains(
  //     DOUYIN_UI_LEXICON.luckyStrikeExclusiveBoundsKeywords,
  //     { matchMode: "all" }
  //   );
  //   const hasDailyCouponsMask = this.ocrService.ocrContains(
  //     DOUYIN_UI_LEXICON.dailyCouponsMaskKeywords,
  //     { matchMode: "all" }
  //   );
  //   const hasGenericPopup =
  //     text("以后再说").findOnce() != null ||
  //     text("取消").findOnce() != null ||
  //     this.ocrService.ocrContains(DOUYIN_UI_LEXICON.commonPopups);

  //   if (activity.indexOf(this.homeActivity) >= 0) {
  //     page = "TASK_HOME";
  //     subPage = "MAIN_HOME";
  //   } else if (activity.indexOf("BulletContainerActivity") >= 0) {
  //     const inExpandHintWindow = Date.now() < this.taskListExpandHintUntil;
  //     const hasAllTasksEntry = this.ocrService.ocrContains(DOUYIN_UI_LEXICON.openAllTasks);
  //     const hasTaskListTitle = this.ocrService.ocrContains(DOUYIN_UI_LEXICON.taskListMarker);
  //     const hasTaskListStructure = this.ocrService.ocrContains(
  //       DOUYIN_UI_LEXICON.taskListStructuralKeywords
  //     );
  //     const hasTaskItems = this.ocrService.ocrContains(DOUYIN_UI_LEXICON.taskListTaskKeywords);

  //     const isTaskListExpanded =
  //       inExpandHintWindow ||
  //       ((hasTaskListStructure || hasTaskListTitle) && hasTaskItems && !hasAllTasksEntry);
  //     if (isTaskListExpanded) {
  //       page = "TASK_LIST";
  //       subPage = "TASK_LIST";
  //     } else {
  //       page = "TASK_PANEL";
  //       subPage = "TASK_PANEL";
  //     }
  //   } else if (activity.indexOf("ExcitingVideoActivity") >= 0) {
  //     page = "AD_VIDEO";
  //     subPage = "AD_FULLSCREEN";
  //   } else {
  //     page = "UNKNOWN";
  //     subPage = "OTHER";
  //   }

  //   if (hasLotteryMask) {
  //     overlay = "LOTTERY_MASK";
  //   } else if (hasFlipCardAction && hasFlipCardTitle) {
  //     overlay = "FLIP_CARD_MASK";
  //   } else if (hasCouponMask) {
  //     overlay = "COUPON_MASK";
  //   } else if (hasSignInRewardMask) {
  //     overlay = "SIGN_IN_REWARD_MASK";
  //   } else if (
  //     hasSignInMask &&
  //     (page === "TASK_HOME" || page === "TASK_PANEL" || page === "TASK_LIST")
  //   ) {
  //     overlay = "SIGN_IN_MASK";
  //   } else if (hasAdConfirmMask && page === "AD_VIDEO") {
  //     overlay = "AD_CONFIRM_MASK";
  //   } else if (hasGenericPopup) {
  //     overlay = "GENERIC_POPUP";
  //   } else if (hasLuckyStrikeExclusiveBoundsMask) {
  //     overlay = "LUCKY_STRIKE_EXCLUSIVE_BONUS_MASK";
  //   } else if (hasDailyCouponsMask) {
  //     overlay = "DAILY_COUPONS_MASK";
  //   } else if (inSplitPacketTaskPage) {
  //     overlay = "SPLIT_PACKET_TASK_PAGE";
  //   }

  //   this.dispatch({ type: "PAGE_DETECTED", page, overlay, subPage });
  // }

  handleEffects(state: any) {
    console.log("handleEffects", state);
    switch (state.page) {
      case "AD_OVER": {
        swipe(500, 1000, 500, 500, 500);

        break;
      }
    }
  }
}
