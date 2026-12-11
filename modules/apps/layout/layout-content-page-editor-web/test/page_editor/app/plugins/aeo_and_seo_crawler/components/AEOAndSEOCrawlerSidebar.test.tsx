/**
 * SPDX-FileCopyrightText: (c) 2026 Liferay, Inc. https://liferay.com
 * SPDX-License-Identifier: LGPL-2.1-or-later OR LicenseRef-Liferay-DXP-EULA-2.0.0-2023-06
 */

import '@testing-library/jest-dom';
import {postDraftInsight} from '@liferay/ai-hub-cell-js-components-web';
import {render, screen} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {fetch} from 'frontend-js-web';
import React from 'react';

import {useSelectItem} from '../../../../../../src/main/resources/META-INF/resources/page_editor/app/contexts/ControlsContext';
import {StoreAPIContextProvider} from '../../../../../../src/main/resources/META-INF/resources/page_editor/app/contexts/StoreContext';
import {State} from '../../../../../../src/main/resources/META-INF/resources/page_editor/app/reducers';
import AEOAndSEOCrawlerSidebar from '../../../../../../src/main/resources/META-INF/resources/page_editor/plugins/aeo_and_seo_crawler/components/AEOAndSEOCrawlerSidebar';

jest.mock('@liferay/ai-hub-cell-js-components-web', () => ({
	RequestTooLargeError: class extends Error {},
	postDraftInsight: jest.fn(),
}));

jest.mock('frontend-js-web', () => ({
	...jest.requireActual('frontend-js-web'),
	fetch: jest.fn(),
}));

jest.mock(
	'../../../../../../src/main/resources/META-INF/resources/page_editor/app/config/index',
	() => ({
		config: {
			getIframeContentURL:
				'/web/guest/trail-gear?p_l_mode=preview&disableCommonStyles=true',
			layoutExternalReferenceCode: 'TRAIL-GEAR-DRAFT',
			siteExternalReferenceCode: 'OUTFITTERS',
		},
	})
);

jest.mock(
	'../../../../../../src/main/resources/META-INF/resources/page_editor/app/contexts/ControlsContext',
	() => {
		const selectItem = jest.fn();

		return {
			useSelectItem: () => selectItem,
		};
	}
);

const DRAFT_HTML =
	'<div id="main-content" class="layout-content"><h2>Why Us?</h2></div>';

const PAGE_SPECIFICATION = {
	pageExperiences: [
		{
			pageElements: [
				{
					externalReferenceCode: 'item-0',
					pageElements: [
						{
							externalReferenceCode: 'item-1',
							pageElementDefinition: {
								fragmentInstance: {
									fragmentEditableElements: [
										{
											fragmentEditableElementValue: {
												fragmentLinkTextValue: {
													textFragmentValue: {
														type: 'Fragment',
													},
												},
												type: 'Text',
											},
											id: 'body',
										},
										{
											fragmentEditableElementValue: {
												fragmentLinkTextValue: {
													textFragmentValue: {
														type: 'Mapped',
													},
												},
												type: 'Text',
											},
											id: 'title',
										},
									],
								},
							},
						},
					],
				},
			],
		},
	],
};

const mockFetch = fetch as jest.Mock;
const mockPostDraftInsight = postDraftInsight as jest.Mock;

function renderSidebar() {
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
								type: 'fragment',
							},
						},
					},
				}) as unknown as State
			}
		>
			<AEOAndSEOCrawlerSidebar />
		</StoreAPIContextProvider>
	);
}

describe('AEOAndSEOCrawlerSidebar', () => {
	beforeEach(() => {
		mockFetch.mockImplementation((url: string) =>
			Promise.resolve(
				url.includes('/page-specifications/')
					? {
							json: () => Promise.resolve(PAGE_SPECIFICATION),
							ok: true,
						}
					: {
							ok: true,
							text: () => Promise.resolve(DRAFT_HTML),
						}
			)
		);
	});

	afterEach(() => {
		mockFetch.mockReset();
		mockPostDraftInsight.mockReset();
		(useSelectItem() as jest.Mock).mockReset();
	});

	it('sends the draft preview render and the item IDs of its page specification', async () => {
		mockPostDraftInsight.mockResolvedValueOnce({
			crawlerInsights: [],
			durations: {agent: 2, crawler: 1},
			results: [],
		});

		renderSidebar();

		await userEvent.click(screen.getByText('scan'));

		expect(mockFetch).toHaveBeenCalledWith(
			'http://localhost/web/guest/trail-gear?p_l_mode=preview&disableCommonStyles=true'
		);
		expect(mockFetch).toHaveBeenCalledWith(
			'http://localhost/o/headless-admin-site/v1.0/sites/OUTFITTERS/page-specifications/TRAIL-GEAR-DRAFT'
		);
		expect(mockPostDraftInsight).toHaveBeenCalledWith({
			html: DRAFT_HTML,
			languageId: 'en_US',
			mappedItemIds: ['item-1:title'],
			pageItemIds: ['item-0', 'item-1'],
			url: 'http://localhost/web/guest/trail-gear',
		});
	});

	it('renders the findings and the crawler insights', async () => {
		mockPostDraftInsight.mockResolvedValueOnce({
			crawlerInsights: [
				{
					classification: 'problem',
					externalReferenceCode: 'MISSING_H1_TAG',
					pageURLs: ['http://localhost/web/guest/trail-gear'],
				},
				{
					classification: 'problem',
					externalReferenceCode: 'EMPTY_HEADING_TAGS',
					pageURLs: [],
				},
			],
			durations: {agent: 2, crawler: 1},
			results: [
				{
					instances: [
						{
							current: 'Why Us?',
							itemId: 'item-1:title',
							reason: 'The heading does not say what the section covers.',
						},
					],
					status: 'finding',
					title: 'Headings Do Not Describe Their Section',
					type: 'NON_DESCRIPTIVE_HEADINGS',
				},
			],
		});

		renderSidebar();

		await userEvent.click(screen.getByText('scan'));

		expect(
			await screen.findByText('Headings Do Not Describe Their Section')
		).toBeInTheDocument();
		expect(
			screen.getByText('MISSING_H1_TAG (problem)')
		).toBeInTheDocument();
		expect(
			screen.queryByText('EMPTY_HEADING_TAGS (problem)')
		).not.toBeInTheDocument();

		await userEvent.click(screen.getByText('show-on-page'));

		expect(useSelectItem()).toHaveBeenCalledWith(
			'101-title',
			expect.objectContaining({itemType: 'editable'})
		);
	});

	it('renders an error when the draft cannot be checked', async () => {
		mockPostDraftInsight.mockRejectedValueOnce(new Error('Unable'));

		renderSidebar();

		await userEvent.click(screen.getByText('scan'));

		expect(
			await screen.findByText('an-unexpected-error-occurred')
		).toBeInTheDocument();
	});
});
