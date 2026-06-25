import { StateMachineEngine } from "./core/StateMachineEngine";
import { OcrService, OCREntry, OCRFindResult } from "./core/OcrService";
export class KuaishouAdVideo {
  private readonly engine: StateMachineEngine;
  private readonly ocrService = new OcrService();
  private tickIntervalMs = 5000;

  constructor() {
    this.engine = new StateMachineEngine({
      name: "kuaishou_ad_video",
      initialState: this.initialState(),
      reducer: (state, action) => this.reducer(state, action),
      tick: () => this.pollOnce(),
      tickIntervalMs: this.tickIntervalMs,
      onStart: () => {
        toastLog("开始运行 快手广告自动关闭");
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
          lostCount: state.page === action.page ? state.lostCount + 1 : 0,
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

  private detectAndDispatchPage() {
    const inTaskCenterPage = this.ocrService.ocrContains([/看广告赚.*/, /瓜分百亿/], {
      matchMode: "all",
    });

    if (inTaskCenterPage) {
      const page = "TASK_CENTER";
      this.dispatch({ type: "PAGE_DETECTED", page });
      return;
    }

    const followAndGet = this.ocrService.ocrContains(["领取后自动关注"], { matchMode: "any" });

    if (followAndGet) {
      const page = "LIVING_STREAMING_POPUP";
      this.dispatch({ type: "PAGE_DETECTED", page });
      return;
    }

    const inLivingStreamingPage = this.ocrService.ocrContains(
      ["说点什么", "更多直播", /关注了主./],
      {
        matchMode: "any",
      }
    );
    if (inLivingStreamingPage) {
      this.dispatch({ type: "PAGE_DETECTED", page: "IN_LIVING_STREAMING_PAGE" });
      return;
    }
    const livingStreamingLeavingConfirm = this.ocrService.ocrContains([/再看\d+秒可得/], {
      matchMode: "any",
    });
    if (livingStreamingLeavingConfirm) {
      this.dispatch({ type: "PAGE_DETECTED", page: "LIVING_STREAM_LEAVING_CONFIRM" });
      return;
    }

    const adVideoFinish = this.ocrService.ocrContains(
      [/已成功领取\d+金币/, /已成功领取奖励/, /己成功领取奖/],
      {
        matchMode: "any",
      }
    );
    const adVideoFinishText = textMatch(/已成功领取\d+金币/).findOnce();

    const adVideoBackPopConfirm = this.ocrService.ocrContains(
      [/本次有额外\d+金币/, /再看\d+个广告再得/, /明天再看\d*个广告/],
      { matchMode: "any" }
    );

    if (adVideoBackPopConfirm) {
      const page = "AD_VIDEO_BACK_POP_CONFIRM";
      this.dispatch({ type: "PAGE_DETECTED", page });
      return;
    }

    if (adVideoFinish || (adVideoFinishText && adVideoFinishText?.visibleToUser?.())) {
      const page = "AD_VIDEO_FINISH";
      this.dispatch({ type: "PAGE_DETECTED", page });
      return;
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
    const lostDuration = state.lostCount * this.tickIntervalMs;
    if (state.page !== "UNKNOWN" && lostDuration >= 1000 * 60 * 2) {
      //打印日志，关闭快手应用后重新打开
      toastLog(`累计已经运行${lostDuration / 1000 / 60}分钟,准备重启快手`);
      shell("am force-stop com.kuaishou.nebula");

      sleep(2000);
      // shell("am start -n com.kuaishou.nebula/com.kwai.opensdk.sdk.container.KwaiSplashActivity");
      // shell("am start -n com.kuaishou.nebula/com.yxcorp.gifshow.HomeActivity");
      launchApp("快手极速版");
      return true;
    }
    switch (state.page) {
      case "TASK_CENTER": {
        const btn = this.ocrService.findByOCR([/看广告赚.*/]);
        if (!btn) {
          return false;
        }
        click(btn.entry.bounds.centerX(), btn.entry.bounds.centerY());
        sleep(500);
        return true;
      }
      case "AD_VIDEO_FINISH": {
        back();
        // const btn = this.ocrService.findByOCR([/已成功领取\d+金币/]);
        // if (!btn) {
        //   return false;
        // }
        // click(btn.entry.bounds.centerX(), btn.entry.bounds.centerY());
        sleep(500);
        return true;
      }
      case "AD_VIDEO_BACK_POP_CONFIRM": {
        // const btn = this.ocrService.findByOCR([/x/i]);
        // console.log("btn", btn);
        // if (!btn) {
        //   return false;
        // }
        desc("close_view").findOnce()?.click();
        // click(btn.entry.bounds.centerX(), btn.entry.bounds.centerY());
        sleep(2000);
        return true;
      }
      case "IN_LIVING_STREAMING_PAGE":
      case "LIVING_STREAMING_POPUP": {
        back();
        sleep(2000);
        break;
      }
      case "LIVING_STREAM_LEAVING_CONFIRM": {
        const btn = this.ocrService.findByOCR(["继续观看"]);
        if (btn) {
          click(btn.entry.bounds.centerX(), btn.entry.bounds.centerY());
          sleep(500);
        } else {
          back();
          sleep(2000);
        }

        break;
      }
      case "UNKNOW": {
        break;
      }

      default: {
        break;
      }
    }
    return false;
  }
}
