/**
 * SPDX-FileCopyrightText: (c) 2026 Liferay, Inc. https://liferay.com
 * SPDX-License-Identifier: LGPL-2.1-or-later OR LicenseRef-Liferay-DXP-EULA-2.0.0-2023-06
 */

import {fetch} from 'frontend-js-web';

import invokeAgent from '../../../src/main/resources/META-INF/resources/js/utils/invokeAgent';
import {RequestTooLargeError} from '../../../src/main/resources/META-INF/resources/js/utils/throwIfRequestTooLarge';

jest.mock('frontend-js-web', () => ({fetch: jest.fn()}));

const mockFetch = fetch as jest.MockedFunction<typeof fetch>;

const authorizationToken = {
	accessToken: 'access-token',
	serviceURL: 'https://ai-hub.liferay.com',
	userToken: 'user-token',
};

const agentArguments = {
	agentDefinitionExternalReferenceCode: 'L_AGENT',
	context: {html: '<h1>Title</h1>', languageId: 'en_US'},
};

function jsonResponse(body: unknown, ok = true, status = ok ? 200 : 500) {
	return {
		json: () => Promise.resolve(body),
		ok,
		status,
		statusText: ok ? 'OK' : 'Internal Server Error',
	};
}

describe('invokeAgent', () => {
	beforeEach(() => {
		mockFetch.mockReset();
	});

	it('invokes the agent synchronously and parses its output', async () => {
		mockFetch.mockResolvedValueOnce(
			jsonResponse(authorizationToken) as never
		);
		mockFetch.mockResolvedValueOnce(
			jsonResponse({output: '{"results":[]}'}) as never
		);

		await expect(invokeAgent(agentArguments)).resolves.toEqual({
			results: [],
		});

		const [url, init] = mockFetch.mock.calls[1] as [string, RequestInit];

		expect(url).toBe(
			'https://ai-hub.liferay.com/o/ai-hub/v1.0/agent-instances'
		);
		expect(JSON.parse(init.body as string)).toEqual({
			agentDefinitionExternalReferenceCode: 'L_AGENT',
			asynchronous: false,
			context: agentArguments.context,
		});

		const headers = init.headers as Headers;

		expect(headers.get('Authorization')).toBe('Bearer access-token');
		expect(headers.get('Liferay-AI-Hub-Cell-On-Behalf-Of')).toBe(
			'user-token'
		);
	});

	it('throws a too-long error when the request is too large', async () => {
		mockFetch.mockResolvedValueOnce(
			jsonResponse(authorizationToken) as never
		);
		mockFetch.mockResolvedValueOnce(jsonResponse({}, false, 413) as never);

		await expect(invokeAgent(agentArguments)).rejects.toBeInstanceOf(
			RequestTooLargeError
		);
	});

	it('throws when the agent returns no output', async () => {
		mockFetch.mockResolvedValueOnce(
			jsonResponse(authorizationToken) as never
		);
		mockFetch.mockResolvedValueOnce(jsonResponse({}) as never);

		await expect(invokeAgent(agentArguments)).rejects.toThrow(
			'The agent did not return an output.'
		);
	});

	it('throws when there is no authorization token', async () => {
		mockFetch.mockResolvedValueOnce(jsonResponse({}, false) as never);

		await expect(invokeAgent(agentArguments)).rejects.toThrow(
			'Unable to generate authorization token.'
		);
	});
});
