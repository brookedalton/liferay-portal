/**
 * SPDX-FileCopyrightText: (c) 2026 Liferay, Inc. https://liferay.com
 * SPDX-License-Identifier: LGPL-2.1-or-later OR LicenseRef-Liferay-DXP-EULA-2.0.0-2023-06
 */

import '@testing-library/jest-dom';
import {invokeAgent} from '@liferay/ai-hub-cell-js-components-web';
import {render, screen} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import React from 'react';

import {useSelectItem} from '../../../../../../src/main/resources/META-INF/resources/page_editor/app/contexts/ControlsContext';
import {StoreAPIContextProvider} from '../../../../../../src/main/resources/META-INF/resources/page_editor/app/contexts/StoreContext';
import {State} from '../../../../../../src/main/resources/META-INF/resources/page_editor/app/reducers';
import AEOAndSEOSidebar from '../../../../../../src/main/resources/META-INF/resources/page_editor/plugins/aeo_and_seo/components/AEOAndSEOSidebar';

jest.mock('@liferay/ai-hub-cell-js-components-web', () => ({
	RequestTooLargeError: class extends Error {},
	invokeAgent: jest.fn(),
}));

jest.mock(
	'../../../../../../src/main/resources/META-INF/resources/page_editor/app/contexts/ControlsContext',
	() => {
		const selectItem = jest.fn();

		return {
			useSelectItem: () => selectItem,
		};
	}
);

const NON_DESCRIPTIVE_HEADINGS_FINDING = {
	instances: [
		{
			current: 'Features',
			itemId: 'item-1:title',
			proposedFix: {value: 'Offline Sync and Exports'},
			reason: 'The heading does not say what the section covers.',
		},
	],
	status: 'finding',
	title: 'Headings Do Not Describe Their Section',
	type: 'NON_DESCRIPTIVE_HEADINGS',
};

const mockInvokeAgent = invokeAgent as jest.Mock;

function renderSidebar() {
	document.body.innerHTML =
		'<div id="page-editor"><h2 data-lfr-editable-id="title">Features</h2></div>';

	render(
		<StoreAPIContextProvider
			dispatch={() => {}}
			getState={() =>
				({
					languageId: 'en_US',
					layoutData: {
						items: {
							'item-1': {
								config: {fragmentEntryLinkId: '101'},
								itemId: 'item-1',
							},
						},
					},
				}) as unknown as State
			}
		>
			<AEOAndSEOSidebar />
		</StoreAPIContextProvider>,
		{container: document.body.appendChild(document.createElement('div'))}
	);
}

describe('AEOAndSEOSidebar', () => {
	afterEach(() => {
		mockInvokeAgent.mockReset();
		(useSelectItem() as jest.Mock).mockReset();
	});

	it('sends the page editor markup to the draft checker', async () => {
		mockInvokeAgent.mockResolvedValueOnce({results: []});

		renderSidebar();

		await userEvent.click(screen.getByText('scan'));

		expect(mockInvokeAgent).toHaveBeenCalledWith({
			agentDefinitionExternalReferenceCode: 'L_SEO_STUDIO_DRAFT_CHECKER',
			context: {
				html: '<div id="page-editor"><h2 data-lfr-editable-id="title">Features</h2></div>',
				languageId: 'en_US',
			},
		});
	});

	it('renders the findings the agent returns', async () => {
		mockInvokeAgent.mockResolvedValueOnce({
			results: [NON_DESCRIPTIVE_HEADINGS_FINDING],
		});

		renderSidebar();

		await userEvent.click(screen.getByText('scan'));

		expect(
			await screen.findByText('Headings Do Not Describe Their Section')
		).toBeInTheDocument();
		expect(
			screen.getByText(
				'The heading does not say what the section covers.'
			)
		).toBeInTheDocument();
		expect(
			screen.getByText('suggestion-Offline Sync and Exports')
		).toBeInTheDocument();
		expect(
			screen.queryByText('checks-that-passed-or-do-not-apply')
		).not.toBeInTheDocument();
		expect(
			screen.queryByText('no-issues-were-found')
		).not.toBeInTheDocument();
	});

	it('renders the checks that pass or do not apply', async () => {
		mockInvokeAgent.mockResolvedValueOnce({
			results: [
				{
					instances: [],
					status: 'pass',
					title: 'Headings Do Not Describe Their Section',
					type: 'NON_DESCRIPTIVE_HEADINGS',
				},
				{
					instances: [],
					reason: 'The page does not contain any images.',
					status: 'not-evaluated',
					title: 'Images Do Not Have Descriptive Alt Text',
					type: 'IMAGES_WITHOUT_DESCRIPTIVE_ALT_TEXT',
				},
			],
		});

		renderSidebar();

		await userEvent.click(screen.getByText('scan'));

		expect(
			await screen.findByText('no-issues-were-found')
		).toBeInTheDocument();
		expect(
			screen.getByText('checks-that-passed-or-do-not-apply')
		).toBeInTheDocument();
		expect(
			screen.getByText('Headings Do Not Describe Their Section')
		).toBeInTheDocument();
		expect(
			screen.getByText('Images Do Not Have Descriptive Alt Text')
		).toBeInTheDocument();
		expect(
			screen.getByText('The page does not contain any images.')
		).toBeInTheDocument();
	});

	it('selects the editable of a finding on the page', async () => {
		mockInvokeAgent.mockResolvedValueOnce({
			results: [NON_DESCRIPTIVE_HEADINGS_FINDING],
		});

		renderSidebar();

		await userEvent.click(screen.getByText('scan'));
		await userEvent.click(await screen.findByText('show-on-page'));

		expect(useSelectItem()).toHaveBeenCalledWith(
			'101-title',
			expect.objectContaining({itemType: 'editable'})
		);
	});

	it('renders an error when the agent fails', async () => {
		mockInvokeAgent.mockRejectedValueOnce(new Error('Unable'));

		renderSidebar();

		await userEvent.click(screen.getByText('scan'));

		expect(
			await screen.findByText('an-unexpected-error-occurred')
		).toBeInTheDocument();
	});
});
