import { describe, expect, it } from 'vitest'
import { GetConfigFields } from './config.js'

describe('GetConfigFields', () => {
	it('stores the PIN as secret-text', () => {
		const pin = GetConfigFields().find((field) => field.id === 'pin')
		expect(pin).toMatchObject({ type: 'secret-text', id: 'pin' })
	})
})
