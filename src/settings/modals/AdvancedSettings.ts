import { Modal, Setting } from "obsidian";
import TelegramSyncPlugin from "src/main";
import { _5sec } from "src/utils/logUtils";
import {
	ConnectionStatusIndicatorType,
	KeysOfConnectionStatusIndicatorType,
	connectionStatusIndicatorSettingName,
} from "src/ConnectionStatusIndicator";

export class AdvancedSettingsModal extends Modal {
	advancedSettingsDiv: HTMLDivElement;
	saved = false;
	constructor(public plugin: TelegramSyncPlugin) {
		super(plugin.app);
	}

	async display() {
		this.addHeader();

		this.addConnectionStatusIndicator();
		this.addDeleteMessagesFromTelegram();
		this.addMessageDelimiterSetting();
		this.addParallelMessageProcessing();
		this.addProxySettings();
	}

	addHeader() {
		this.contentEl.empty();
		this.advancedSettingsDiv = this.contentEl.createDiv();
		this.titleEl.setText("Advanced settings");
	}

	addMessageDelimiterSetting() {
		new Setting(this.advancedSettingsDiv)
			.setName(`Default delimiter "***" between messages`)
			.setDesc("Turn off for using a custom delimiter, which you can set in the template file")
			.addToggle((toggle) => {
				toggle.setValue(this.plugin.settings.defaultMessageDelimiter);
				toggle.onChange(async (value) => {
					this.plugin.settings.defaultMessageDelimiter = value;
					await this.plugin.saveSettings();
				});
			});
	}

	addParallelMessageProcessing() {
		new Setting(this.advancedSettingsDiv)
			.setName(`Parallel message processing`)
			.setDesc("Turn on for faster message and file processing. Caution: may disrupt message order")
			.addToggle((toggle) => {
				toggle.setValue(this.plugin.settings.parallelMessageProcessing);
				toggle.onChange(async (value) => {
					this.plugin.settings.parallelMessageProcessing = value;
					await this.plugin.saveSettings();
				});
			});
	}

	addConnectionStatusIndicator() {
		new Setting(this.advancedSettingsDiv)
			.setName(connectionStatusIndicatorSettingName)
			.setDesc("Choose when you want to see the connection status indicator")
			.addDropdown((dropDown) => {
				dropDown.addOptions(ConnectionStatusIndicatorType);
				dropDown.setValue(this.plugin.settings.connectionStatusIndicatorType);
				dropDown.onChange(async (value) => {
					this.plugin.settings.connectionStatusIndicatorType = value as KeysOfConnectionStatusIndicatorType;
					this.plugin.connectionStatusIndicator?.update();
					await this.plugin.saveSettings();
				});
			});
	}

	addDeleteMessagesFromTelegram() {
		new Setting(this.advancedSettingsDiv)
			.setName("Delete messages from Telegram")
			.setDesc(
				"The Telegram messages will be deleted after processing them. If disabled, the Telegram messages will be marked as processed",
			)
			.addToggle((toggle) => {
				toggle.setValue(this.plugin.settings.deleteMessagesFromTelegram);
				toggle.onChange(async (value) => {
					this.plugin.settings.deleteMessagesFromTelegram = value;
					await this.plugin.saveSettings();
				});
			});
	}

	addProxySettings() {
		new Setting(this.advancedSettingsDiv).setName("Proxy").setHeading();

		// Enable/disable proxy
		new Setting(this.advancedSettingsDiv)
			.setName("Enable proxy")
			.setDesc(
				"Route Telegram connections through a proxy. Useful if Telegram is blocked in your region. " +
				"Restart the plugin after changing proxy settings.",
			)
			.addToggle((toggle) => {
				toggle.setValue(this.plugin.settings.proxyEnabled);
				toggle.onChange(async (value) => {
					this.plugin.settings.proxyEnabled = value;
					await this.plugin.saveSettings();
					// re-render to show/hide proxy fields
					await this.display();
				});
			});

		if (!this.plugin.settings.proxyEnabled) return;

		// Proxy type
		new Setting(this.advancedSettingsDiv)
			.setName("Proxy type")
			.setDesc(
				"MTProxy — native Telegram MTProto proxy (for MTProto/user connection and Bot API via SOCKS5). " +
				"SOCKS5 — standard SOCKS5 proxy (for both connections).",
			)
			.addDropdown((dropDown) => {
				dropDown.addOption("MTProxy", "MTProxy");
				dropDown.addOption("socks5", "SOCKS5");
				dropDown.setValue(this.plugin.settings.proxyType);
				dropDown.onChange(async (value) => {
					this.plugin.settings.proxyType = value as "MTProxy" | "socks5";
					await this.plugin.saveSettings();
					await this.display();
				});
			});

		// Host
		new Setting(this.advancedSettingsDiv)
			.setName("Proxy host")
			.setDesc("IP address or hostname of the proxy server")
			.addText((text) => {
				text.setPlaceholder("e.g. 1.2.3.4 or proxy.example.com")
					.setValue(this.plugin.settings.proxyHost)
					.onChange(async (value) => {
						this.plugin.settings.proxyHost = value.trim();
						await this.plugin.saveSettings();
					});
			});

		// Port
		new Setting(this.advancedSettingsDiv)
			.setName("Proxy port")
			.setDesc("Port number of the proxy server (e.g. 443, 8080)")
			.addText((text) => {
				text.setPlaceholder("443")
					.setValue(this.plugin.settings.proxyPort.toString())
					.onChange(async (value) => {
						const port = parseInt(value, 10);
						if (!isNaN(port) && port > 0 && port <= 65535) {
							this.plugin.settings.proxyPort = port;
							await this.plugin.saveSettings();
						}
					});
			});

		// Secret (MTProxy only)
		if (this.plugin.settings.proxyType === "MTProxy") {
			new Setting(this.advancedSettingsDiv)
				.setName("MTProxy secret")
				.setDesc(
					"Secret key for MTProxy (hex string, e.g. dd<32 hex chars> or just <32 hex chars>). " +
					"Found in the proxy invite link after 'secret='.",
				)
				.addText((text) => {
					text.setPlaceholder("dd<32 hex chars>")
						.setValue(this.plugin.settings.proxySecret)
						.onChange(async (value) => {
							this.plugin.settings.proxySecret = value.trim();
							await this.plugin.saveSettings();
						});
				});
		}
	}

	onOpen() {
		this.display();
	}
}
