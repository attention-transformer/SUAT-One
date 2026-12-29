# 深理日常 · Flutter 客户端

内置原生总览、周课表、考试、成绩、设施入口和个人设置。课表、成绩、日程和收藏以这台设备的资料为准。详细工具使用签名包内的网页，与原生界面共享本机数据。随机路径下的回环服务只提供随包文件和固定的公开栏目读取，不能查询个人数据。学校登录页面和公开站牌各自使用独立控制器，均不注册应用消息通道。

## 复现构建

本轮使用 Flutter 3.50.4、Dart 3.14.4、JDK 21 和 Android SDK 36。GitHub 源码不跟踪生成的离线资源。首次检出或更改网页、课表解析脚本、公开资料后，先在项目根目录执行前两条命令。发布页单独提供的源码包也保留了生成好的资源。安装安卓依赖前需要使用者同意 [Android SDK 许可](https://developer.android.com/studio/terms)。

```sh
npm ci --include=optional
npm run build
cd mobile
flutter pub get
dart analyze --fatal-infos lib test
flutter test --no-pub --concurrency=1
flutter build apk --release --split-per-abi --target-platform android-arm,android-arm64,android-x64
cd ..
node tools/check-android.cjs --build
```

APK 位于 `mobile/build/app/outputs/flutter-apk`。最低 Android API 24，实际可用性还取决于 Android System WebView 版本。签名包的网页使用较新的浏览器功能。测试包默认用本机安卓调试证书签名。正式上架需要应用所有者配置自己的签名、包名、版本与合规资料，见 [Flutter Android 发布说明](https://docs.flutter.dev/deployment/android)。不同证书不能直接覆盖更新同一应用，迁移前先导出个人备份。不要把签名文件、密钥、学校数据或本机配置放进源码包。

## 旧版覆盖升级

在项目根目录运行 `node tools/check-android.cjs --build` 验证本地 APK。开发机各自的测试签名可以不同。对外发布前还须运行 `node tools/check-android.cjs --build --upgrade`，对照上一个公开版的签名证书。如果签名不一致，应停止发包并核对构建环境。密钥只保留在原构建机上，不能纳入仓库或交付文件。

发包验收还需在空设备先装上次公开 APK，保存一条演示课程，原位升级后检查版本、时间地点、重启与导出。签名一致只是必要条件。已经装有个人数据的设备请先做加密备份。

## iOS 工程

在有 Xcode 的 Mac 上配置 Flutter，用 `flutter doctor -v` 检查 iOS 工具链。进入 `mobile` 后运行 `flutter pub get`，打开 `ios/Runner.xcworkspace`。有资格使用 App Groups 的开发者需给 Runner 和 Schedule 选择同一 Team，签名和 App Group 均应有效。示例配置如下。

| 项目 | 设置 |
| --- | --- |
| 主应用 | `dev.suatone.daily` |
| 组件 | 见 Schedule 的 PRODUCT_BUNDLE_IDENTIFIER，必须属于同一主应用 |
| 共享组 | `group.dev.suatone.daily` |
| 部署目标 | iOS 15 起 |
| 版本 | 2.0.0，构建号 20004，保持主应用与扩展一致 |

更换标识时同时更新工程设置、两个 entitlements 和 Swift 中的组名。Flutter 与平台通道使用同一个字符串标识，不需要随 Bundle ID 改名。先做不带签名的编译，再用本人签名在真机测试，最后由开发者决定是否打包。

```sh
flutter build ios --release --no-codesign --build-name=2.0.0 --build-number=20004
flutter build ipa --release --build-name=2.0.0 --build-number=20004
```

请在设备上检查登录跳转、WebKit 文件选择、应用切到后台再回来、组件日程变更、日历确认、系统提醒和离线重启。iOS 端已核对工程引用、描述文件与共享组，尚未在 Mac 编译、签名或在 iPhone 真机验收。参阅 [Flutter iOS 发布说明](https://docs.flutter.dev/deployment/ios)。

## 验证范围与隐私

- 校方登录只在校方页面完成。用户点击核对时，客户端只处理允许的课表字段或可见表格。成绩和排课不经移动服务中转。确认导入后，已配对设备会按设置同步日程和成绩。
- 自主更新公开消息需联网。手机默认手动，前台自动更新可在消息页开启。访问来源包括学校、深圳先进院、万事通简报和其公开数据。不会读取登录 Cookie 或把本机记录发给这些站点。
- 安卓仅对随包登记的深圳先进院栏目，在服务端遗漏中间证书时用公开的 GeoTrust TLS RSA CA G1 补齐验证链。由系统检查证书链和主机名，不增加可信根。学校更新证书后请按[接入说明](../docs/参考项目与接入边界.md)复核。
- 正式站牌读取以公众乘客页为准。只在前台查看时检查，切换站点后旧结果失效。若没有有效数据，请查看正式入口。应用不采集手机定位或分享行程。
- 设备提醒和组件默认关闭。系统通知不展示具体成绩或课程标题。开启小组件后桌面会显示下一项课程或考试及地点。日历只在用户明确点击后交给系统编辑或导出。Android 的准时提醒使用单独的系统权限，未授权会改用普通提醒。
- 备份可以包含成绩与备注。妥善保护备份密码和同步码。卸载应用、清除应用数据或重置网页存储前先备份。

