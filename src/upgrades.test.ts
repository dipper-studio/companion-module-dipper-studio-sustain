import type { CompanionMigrationAction } from '@companion-module/base'
import { describe, expect, it } from 'vitest'
import { ACTION_BY_ID } from './catalog/actions.js'
import { ensureMuteModeToggle, migratePinToSecrets, renameTransportGo } from './upgrades.js'

describe('renameTransportGo', () => {
	it('moves transport_go buttons to transport_start', () => {
		const go = { id: '1', controlId: 'c', actionId: 'transport_go', options: {} } as unknown as CompanionMigrationAction
		const stop = {
			id: '2',
			controlId: 'c',
			actionId: 'transport_stop',
			options: {},
		} as unknown as CompanionMigrationAction
		const result = renameTransportGo(
			{ currentConfig: {} as never },
			{ config: null, secrets: null, actions: [go, stop], feedbacks: [] },
		)
		expect(result.updatedActions.map((a) => a.actionId)).toEqual(['transport_start'])
		expect(ACTION_BY_ID.has('transport_start')).toBe(true)
		expect(stop.actionId).toBe('transport_stop')
	})
})

describe('ensureMuteModeToggle', () => {
	it('fills missing mute mode with toggle and leaves set modes alone', () => {
		const missing = {
			id: '1',
			controlId: 'c',
			actionId: 'mixer_click_mute',
			options: {},
		} as unknown as CompanionMigrationAction
		const set = {
			id: '2',
			controlId: 'c',
			actionId: 'tracks_mute',
			options: { mode: 'mute' },
		} as unknown as CompanionMigrationAction
		const other = {
			id: '3',
			controlId: 'c',
			actionId: 'transport_start',
			options: {},
		} as unknown as CompanionMigrationAction
		const result = ensureMuteModeToggle(
			{ currentConfig: {} as never },
			{ config: null, secrets: null, actions: [missing, set, other], feedbacks: [] },
		)
		expect(result.updatedActions).toEqual([missing])
		expect(missing.options.mode).toEqual({ isExpression: false, value: 'toggle' })
		expect(set.options.mode).toBe('mute')
	})
})

describe('migratePinToSecrets', () => {
	it('copies config.pin into secrets and strips it from config', () => {
		const result = migratePinToSecrets(
			{ currentConfig: {} as never },
			{
				config: { host: '10.0.0.2', port: 53100, pin: '4242' } as never,
				secrets: null,
				actions: [],
				feedbacks: [],
			},
		)
		expect(result.updatedConfig).toEqual({ host: '10.0.0.2', port: 53100 })
		expect(result.updatedSecrets).toEqual({ pin: '4242' })
	})

	it('keeps an existing secrets PIN and still strips config.pin', () => {
		const result = migratePinToSecrets(
			{ currentConfig: {} as never },
			{
				config: { host: '127.0.0.1', port: 53100, pin: 'old' } as never,
				secrets: { pin: 'kept' },
				actions: [],
				feedbacks: [],
			},
		)
		expect(result.updatedSecrets).toEqual({ pin: 'kept' })
		expect(result.updatedConfig).toEqual({ host: '127.0.0.1', port: 53100 })
	})

	it('does nothing when config no longer has a PIN', () => {
		const result = migratePinToSecrets(
			{ currentConfig: {} as never },
			{ config: { host: '127.0.0.1', port: 53100 }, secrets: { pin: '4242' }, actions: [], feedbacks: [] },
		)
		expect(result.updatedConfig).toBeNull()
		expect(result.updatedSecrets).toBeUndefined()
	})
})
