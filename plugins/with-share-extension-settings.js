const fs = require('fs');
const path = require('path');
const { withXcodeProject } = require('expo/config-plugins');

// expo-sharing が決めている、共有の拡張のターゲット名（フォルダ名も同じ）
const EXTENSION_NAME = 'expo-sharing-extension';
const FILE_NAME = 'PrivacyInfo.xcprivacy';

// 拡張のコード（expo-sharing の ShareIntoViewController と ShareIntoFileStore）が使う API の理由。
//   1C8F.1: 同じ App Group のアプリと UserDefaults を共有する
//   C617.1: App Group の入れ物にあるファイルの日時を見る
const PRIVACY_INFO = `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
	<key>NSPrivacyAccessedAPITypes</key>
	<array>
		<dict>
			<key>NSPrivacyAccessedAPIType</key>
			<string>NSPrivacyAccessedAPICategoryUserDefaults</string>
			<key>NSPrivacyAccessedAPITypeReasons</key>
			<array>
				<string>1C8F.1</string>
			</array>
		</dict>
		<dict>
			<key>NSPrivacyAccessedAPIType</key>
			<string>NSPrivacyAccessedAPICategoryFileTimestamp</string>
			<key>NSPrivacyAccessedAPITypeReasons</key>
			<array>
				<string>C617.1</string>
			</array>
		</dict>
	</array>
	<key>NSPrivacyCollectedDataTypes</key>
	<array/>
	<key>NSPrivacyTracking</key>
	<false/>
</dict>
</plist>
`;

/**
 * 共有の拡張に、expo-sharing が入れないものを足す。
 *   - プライバシーマニフェスト。ないと、理由の説明が必要な API を使う拡張になってしまう。
 *   - 署名のチームと対応端末。Expo が本体に入れる時点では、拡張のターゲットがまだない。
 *
 * app.json では expo-sharing より前に書くこと。この種の処理は後に書いたものから動くので、
 * 前に書かないと、拡張のターゲットがまだない。
 */
module.exports = function withShareExtensionSettings(config) {
  return withXcodeProject(config, (config) => {
    const project = config.modResults;
    const objects = project.hash.project.objects;

    const target = findByName(objects.PBXNativeTarget, EXTENSION_NAME);
    const group = findByName(objects.PBXGroup, EXTENSION_NAME);
    const resources = target?.value.buildPhases
      .map((phase) => objects.PBXResourcesBuildPhase[phase.value])
      .find(Boolean);
    // expo-sharing の更新で形が変わったときに、気付かず足さないまま配らないようにする
    if (!group || !resources) {
      throw new Error('共有の拡張が見つからず、設定を足せませんでした。');
    }

    const configurations = objects.XCConfigurationList[target.value.buildConfigurationList];
    for (const { value } of configurations.buildConfigurations) {
      const { buildSettings } = objects.XCBuildConfiguration[value];
      if (config.ios.appleTeamId) buildSettings.DEVELOPMENT_TEAM = config.ios.appleTeamId;
      if (!config.ios.supportsTablet) buildSettings.TARGETED_DEVICE_FAMILY = '"1"';
    }

    const folder = path.join(config.modRequest.platformProjectRoot, EXTENSION_NAME);
    fs.mkdirSync(folder, { recursive: true });
    fs.writeFileSync(path.join(folder, FILE_NAME), PRIVACY_INFO);

    // --no-clean で作り直したときは、前に足したものが残っている
    if (!resources.files.some((file) => file.comment?.startsWith(FILE_NAME))) {
      const file = project.addFile(FILE_NAME, group.key);
      file.uuid = project.generateUuid();
      file.group = 'Resources';
      project.addToPbxBuildFileSection(file);
      resources.files.push({ value: file.uuid, comment: `${FILE_NAME} in Resources` });
    }
    return config;
  });
};

/** 名前は、今作ったものではそのまま、ファイルから読んだものでは引用符つきになる */
function findByName(section, name) {
  const found = Object.entries(section).find(
    ([, value]) => value.name === name || value.name === `"${name}"`,
  );
  return found && { key: found[0], value: found[1] };
}
