import { createServer, type AddressInfo, type Server, type Socket } from 'node:net'
import { afterEach, describe, expect, it } from 'vitest'
import { SustainClient } from './client.js'
import { decodeOscMessage, encodeOscMessage, SlipDecoder, slipEncode, type DecodedOscMessage } from './osc.js'

type ReplyMode = 'ok' | 'bad-pin' | 'locked'

type FakeSustain = {
	port: number
	connections: number
	messages: DecodedOscMessage[]
	addresses: () => string[]
	drop: () => void
	close: () => Promise<void>
}

const servers: FakeSustain[] = []
const clients: SustainClient[] = []

afterEach(async () => {
	for (const client of clients) client.destroy()
	clients.length = 0
	for (const server of servers) await server.close()
	servers.length = 0
})

async function waitFor(predicate: () => boolean, timeoutMs = 4000): Promise<void> {
	const start = Date.now()
	while (Date.now() - start < timeoutMs) {
		if (predicate()) return
		await new Promise((resolve) => setTimeout(resolve, 15))
	}
	throw new Error('timed out waiting for condition')
}

function reply(socket: Socket, address: string, body: unknown): void {
	socket.write(slipEncode(encodeOscMessage(address, [JSON.stringify(body)])))
}

async function startFakeSustain(mode: ReplyMode = 'ok', expectedPin = '1234'): Promise<FakeSustain> {
	const sockets = new Set<Socket>()
	const messages: DecodedOscMessage[] = []
	let connections = 0

	const server: Server = createServer((socket) => {
		connections += 1
		sockets.add(socket)
		const slip = new SlipDecoder()
		socket.on('data', (chunk: Buffer) => {
			for (const frame of slip.push(chunk)) {
				const msg = decodeOscMessage(frame)
				if (!msg) continue
				messages.push(msg)
				if (msg.address === '/sustain/connect') {
					const pin = msg.args[0]?.type === 'string' ? msg.args[0].value : ''
					if (mode === 'locked') {
						reply(socket, '/sustain/reply/connect', { status: 'error', reason: 'locked' })
					} else if (mode === 'bad-pin' || pin !== expectedPin) {
						reply(socket, '/sustain/reply/connect', { status: 'error', reason: 'bad-pin' })
					} else {
						reply(socket, '/sustain/reply/connect', { status: 'ok' })
					}
				} else if (msg.address === '/sustain/subscribe') {
					reply(socket, '/sustain/reply/subscribe', { status: 'ok' })
				} else if (msg.address === '/sustain/version') {
					reply(socket, '/sustain/reply/version', {
						status: 'ok',
						data: { apiVersion: 1, product: 'sustain', version: '0.0.0-test' },
					})
				}
			}
		})
		socket.on('close', () => sockets.delete(socket))
	})

	await new Promise<void>((resolve, reject) => {
		server.once('error', reject)
		server.listen(0, '127.0.0.1', () => resolve())
	})
	const addr = server.address() as AddressInfo

	const handle: FakeSustain = {
		port: addr.port,
		get connections() {
			return connections
		},
		messages,
		addresses: () => messages.map((m) => m.address),
		drop: () => {
			for (const socket of sockets) socket.destroy()
		},
		close: async () => {
			for (const socket of sockets) socket.destroy()
			await new Promise<void>((resolve, reject) => {
				server.close((err) => (err ? reject(err) : resolve()))
			})
		},
	}
	servers.push(handle)
	return handle
}

function startClient(port: number, pin = '1234'): { client: SustainClient; statuses: string[] } {
	const client = new SustainClient()
	clients.push(client)
	const statuses: string[] = []
	client.on('status', (status: string, message?: string) => {
		statuses.push(message ? `${status}:${message}` : status)
	})
	void client.connect('127.0.0.1', port, pin)
	return { client, statuses }
}

describe('SustainClient', () => {
	it('connects, authenticates with the PIN, subscribes, and asks for version', async () => {
		const server = await startFakeSustain()
		const { client, statuses } = startClient(server.port)

		await waitFor(() => client.currentState.session.connected && statuses.includes('ok'))
		expect(server.addresses()).toEqual(['/sustain/connect', '/sustain/subscribe', '/sustain/version'])
		expect(server.messages[0]?.args).toEqual([{ type: 'string', value: '1234' }])
		expect(client.currentState.session).toMatchObject({
			connected: true,
			apiVersion: 1,
			version: '0.0.0-test',
		})
	})

	it('surfaces a bad PIN and stays disconnected', async () => {
		const server = await startFakeSustain('bad-pin')
		const { client, statuses } = startClient(server.port)

		await waitFor(() => statuses.some((s) => s.includes('Bad PIN')))
		expect(client.currentState.session.connected).toBe(false)
		expect(server.addresses()).toContain('/sustain/connect')
	})

	it('surfaces a locked PIN', async () => {
		const server = await startFakeSustain('locked')
		const { statuses } = startClient(server.port)

		await waitFor(() => statuses.some((s) => s.includes('PIN locked')))
	})

	it('re-auths, subscribes, and requests version after a TCP reconnect', async () => {
		const server = await startFakeSustain()
		const { client, statuses } = startClient(server.port)

		await waitFor(() => client.currentState.session.connected)
		expect(server.connections).toBe(1)
		server.drop()
		await waitFor(() => !client.currentState.session.connected)
		await waitFor(() => server.connections === 2 && client.currentState.session.connected, 8000)
		expect(server.addresses().filter((a) => a === '/sustain/connect')).toHaveLength(2)
		expect(server.addresses().filter((a) => a === '/sustain/subscribe')).toHaveLength(2)
		expect(server.addresses().filter((a) => a === '/sustain/version')).toHaveLength(2)
		expect(statuses.filter((s) => s === 'ok').length).toBeGreaterThanOrEqual(2)
	})

	it('refuses to send an OSC address that is not on the allow-list', async () => {
		const server = await startFakeSustain()
		const { client } = startClient(server.port)
		await waitFor(() => client.currentState.session.connected)

		await expect(client.send('/sustain/not-a-real-route')).rejects.toThrow(/allow-list|unknown OSC/i)
		expect(server.addresses()).not.toContain('/sustain/not-a-real-route')
	})
})
