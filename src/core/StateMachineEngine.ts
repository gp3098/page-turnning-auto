import { BehaviorSubject, Subject, Subscription, interval } from "rxjs";
import { scan, takeUntil, distinctUntilChanged, tap } from "rxjs/operators";
import { AdState, GlobalState } from "./Enums";

export interface StateMachineEngineOptions<TState, TAction> {
  name: string;
  initialState: TState;
  reducer: (state: TState, action: TAction) => TState;
  tick: (state: TState, dispatch: (action: TAction) => void) => void;
  handleEffects: (state: TState) => void;
  tickIntervalMs?: number;
  onStart?: () => void;
  onStop?: () => void;
  logger?: (state: TState) => void;
  onError?: (error: unknown) => void;
}

export class StateMachineEngine<TState = unknown, TAction = unknown> {
  public readonly state$: BehaviorSubject<TState>;
  private readonly action$ = new Subject<TAction>();
  private readonly destroy$ = new Subject<void>();
  private readonly tickIntervalMs: number;
  private sensorSubscription: Subscription | null = null;
  private isDestroyed = false;

  constructor(private readonly options: StateMachineEngineOptions<TState, TAction>) {
    if (this.isEngineOptions(options)) {
      this.tickIntervalMs = options.tickIntervalMs || 1500;
      this.state$ = new BehaviorSubject<TState>(options.initialState);
      this.setupStateMachine();
      this.initEffects();
      this.setupLogger();
      return;
    }

    this.tickIntervalMs = 1500;
    this.state$ = new BehaviorSubject<TState>(GlobalState.INIT as TState);
  }

  private isEngineOptions(
    input: StateMachineEngineOptions<TState, TAction>
  ): input is StateMachineEngineOptions<TState, TAction> {
    return typeof (input as StateMachineEngineOptions<TState, TAction>).reducer === "function";
  }

  private get engineOptions(): StateMachineEngineOptions<TState, TAction> {
    return this.options as StateMachineEngineOptions<TState, TAction>;
  }

  public start() {
    this.isDestroyed = false;
    if (this.engineOptions.onStart) {
      this.engineOptions.onStart();
    }
    this.initSensor();
  }

  public initSensor() {
    if (this.sensorSubscription) {
      return;
    }

    this.sensorSubscription = interval(this.tickIntervalMs)
      .pipe(takeUntil(this.destroy$))
      .subscribe(() => {
        if (this.isDestroyed) {
          return;
        }

        try {
          this.engineOptions.tick(this.state$.getValue(), (action) => this.dispatch(action));
        } catch (error) {
          if (this.engineOptions.onError) {
            this.engineOptions.onError(error);
          } else {
            console.error(`[${this.engineOptions.name}] State machine tick failed`, error);
          }
        }
      });
  }

  public stop() {
    if (this.isDestroyed) {
      return;
    }

    this.isDestroyed = true;
    // this.engineOptions.onStop();
    this.destroy$.next();
    this.destroy$.complete();
    if (this.sensorSubscription) {
      this.sensorSubscription.unsubscribe();
      this.sensorSubscription = null;
    }
  }

  public dispatch(action: TAction) {
    if (this.isDestroyed) {
      return;
    }
    this.action$.next(action);
  }

  public getState(): TState {
    return this.state$.getValue();
  }

  public setupLogger() {
    if (!this.engineOptions.logger) {
      return;
    }

    this.state$.pipe(takeUntil(this.destroy$)).subscribe((state) => {
      if (this.engineOptions.logger) {
        this.engineOptions.logger(state);
      }
    });
  }

  private setupStateMachine() {
    this.action$
      .pipe(
        scan(
          (state, action) => this.engineOptions.reducer(state, action),
          this.engineOptions.initialState
        ),
        takeUntil(this.destroy$)
      )
      .subscribe(this.state$);
  }

  // =========================
  // 副作用层（自动操作）
  // =========================
  private initEffects() {
    this.state$
      .pipe(
        distinctUntilChanged((a, b) => JSON.stringify(a) === JSON.stringify(b)),
        tap((state) => this.engineOptions.handleEffects(state))
      )
      .subscribe();
  }
}
