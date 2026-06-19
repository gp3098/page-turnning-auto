import { TaskHelper } from "./TaskHelper";
import { KuaishouAdVideo } from "./KuaishouAdVideo";
ui.layout(
  `<vertical>
      <appbar>
          <toolbar title="自动化任务中心" bg="#2196F3" />
      </appbar>
      <button id="btnTaskHelper" text="▶ 红果自动翻页" style="Widget.AppCompat.Button.Colored" padding="15" margin="10" />
      <button id="kuaishouAdVideoBtnHelper" text="▶ 快手广告自动关闭" style="Widget.AppCompat.Button.Colored" padding="15" margin="10" />
  </vertical>`
);

(ui as any).btnTaskHelper.on("click", function () {
  threads.start(() => {
    // launchApp("抖音商城");
    // sleep(2000);
    const taskHelper = new TaskHelper();
    taskHelper.start();
  });
});

(ui as any).kuaishouAdVideoBtnHelper.on("click", function () {
  threads.start(() => {
    const kuaishouAdVideo = new KuaishouAdVideo();
    kuaishouAdVideo.start();
  });
});
