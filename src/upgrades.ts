import type { CompanionStaticUpgradeScript } from '@companion-module/base'
import type { ModuleConfig, ModuleSecrets } from './config.js'

const MUTE_ACTION_IDS = new Set([
	'mixer_click_mute',
	'mixer_pad_mute',
	'mixer_master_mute',
	'tracks_mute',
	'tracks_guide_mute',
	'tracks_role_mute',
])

/** sustain replaced `/sustain/transport/go` with `/sustain/transport/start`. */
export const renameTransportGo: CompanionStaticUpgradeScript<ModuleConfig, ModuleSecrets> = (_context, props) => {
	const updatedActions = props.actions.filter((a) => a.actionId === 'transport_go')
	for (const action of updatedActions) action.actionId = 'transport_start'
	return { updatedConfig: null, updatedActions, updatedFeedbacks: [] }
}

/**
 * Mute presets used to omit `mode`; Companion 5.1 then rejects the press
 * (“Value is not in the list of choices”) and never sends OSC.
 */
export const ensureMuteModeToggle: CompanionStaticUpgradeScript<ModuleConfig, ModuleSecrets> = (_context, props) => {
	const updatedActions = props.actions.filter((a) => MUTE_ACTION_IDS.has(a.actionId) && a.options.mode == null)
	for (const action of updatedActions) {
		action.options.mode = { isExpression: false, value: 'toggle' }
	}
	return { updatedConfig: null, updatedActions, updatedFeedbacks: [] }
}

type LegacyConfig = ModuleConfig & { pin?: unknown }

/**
 * PIN used to live on the plaintext config. Copy it into secrets and drop it
 * from config so existing connections keep authenticating.
 */
export const migratePinToSecrets: CompanionStaticUpgradeScript<ModuleConfig, ModuleSecrets> = (_context, props) => {
	if (!props.config) {
		return { updatedConfig: null, updatedActions: [], updatedFeedbacks: [] }
	}
	const raw = props.config as LegacyConfig
	if (!Object.prototype.hasOwnProperty.call(raw, 'pin')) {
		return { updatedConfig: null, updatedActions: [], updatedFeedbacks: [] }
	}
	const { pin: legacyPin, host, port } = raw
	const copied = typeof legacyPin === 'string' ? legacyPin : ''
	const existing = typeof props.secrets?.pin === 'string' ? props.secrets.pin : ''
	return {
		updatedConfig: { host, port },
		updatedSecrets: { pin: existing || copied },
		updatedActions: [],
		updatedFeedbacks: [],
	}
}

export const UpgradeScripts: CompanionStaticUpgradeScript<ModuleConfig, ModuleSecrets>[] = [
	renameTransportGo,
	ensureMuteModeToggle,
	migratePinToSecrets,
]
