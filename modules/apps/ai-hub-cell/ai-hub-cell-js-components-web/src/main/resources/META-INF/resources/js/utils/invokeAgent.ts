/**
 * SPDX-FileCopyrightText: (c) 2026 Liferay, Inc. https://liferay.com
 * SPDX-License-Identifier: LGPL-2.1-or-later OR LicenseRef-Liferay-DXP-EULA-2.0.0-2023-06
 */

import {fetch} from 'frontend-js-web';

import postAuthorizationToken from './postAuthorizationToken';
import throwIfRequestTooLarge from './throwIfRequestTooLarge';

export default async function invokeAgent<T>({
	agentDefinitionExternalReferenceCode,
	context,
}: {
	agentDefinitionExternalReferenceCode: string;
	context: Record<string, string>;
}): Promise<T> {
	const authorizationToken = await postAuthorizationToken();

	if (!authorizationToken) {
		throw new Error('Unable to generate authorization token.');
	}

	const response = await fetch(
		`${authorizationToken.serviceURL}/o/ai-hub/v1.0/agent-instances`,
		{
			body: JSON.stringify({
				agentDefinitionExternalReferenceCode,
				asynchronous: false,
				context,
			}),
			headers: new Headers({
				'Accept': 'application/json',
				'Authorization': `Bearer ${authorizationToken.accessToken}`,
				'Content-Type': 'application/json',
				'Liferay-AI-Hub-Cell-On-Behalf-Of':
					authorizationToken.userToken,
			}),
			method: 'POST',
		}
	);

	throwIfRequestTooLarge(
		response,
		Liferay.Language.get('the-content-is-too-long-shorten-it-and-try-again')
	);

	if (!response.ok) {
		throw new Error(`Unable to invoke agent: ${response.statusText}`);
	}

	const {output} = await response.json();

	if (!output) {
		throw new Error('The agent did not return an output.');
	}

	return JSON.parse(output) as T;
}
