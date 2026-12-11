/**
 * SPDX-FileCopyrightText: (c) 2026 Liferay, Inc. https://liferay.com
 * SPDX-License-Identifier: LGPL-2.1-or-later OR LicenseRef-Liferay-DXP-EULA-2.0.0-2023-06
 */

import ClayAlert from '@clayui/alert';
import ClayButton from '@clayui/button';
import ClayLoadingIndicator from '@clayui/loading-indicator';
import {
	RequestTooLargeError,
	postDraftInsight,
} from '@liferay/ai-hub-cell-js-components-web';
import {fetch, sub} from 'frontend-js-web';
import React, {useState} from 'react';

import {ITEM_ACTIVATION_ORIGINS} from '../../../app/config/constants/itemActivationOrigins';
import {ITEM_TYPES} from '../../../app/config/constants/itemTypes';
import {config} from '../../../app/config/index';
import {useSelectItem} from '../../../app/contexts/ControlsContext';
import {useSelector} from '../../../app/contexts/StoreContext';
import selectLanguageId from '../../../app/selectors/selectLanguageId';
import {isFragment} from '../../../app/utils/isFragment';
import SidebarPanelHeader from '../../../common/components/SidebarPanelHeader';

interface CrawlerInsight {
	classification: string;
	externalReferenceCode: string;
	pageURLs: string[];
}

interface FragmentEditableElement {
	fragmentEditableElementValue: object;
	id: string;
}

interface PageElement {
	externalReferenceCode: string;
	pageElementDefinition?: {
		fragmentInstance?: {
			fragmentEditableElements?: FragmentEditableElement[];
		};
	};
	pageElements?: PageElement[];
}

interface PageSpecification {
	pageExperiences: {pageElements?: PageElement[]}[];
}

interface Instance {
	current: string;
	itemId: string;
	proposedFix?: {value: string};
	reason: string;
}

interface Result {
	instances?: Instance[];
	reason?: string;
	status: 'finding' | 'not-evaluated' | 'pass';
	title: string;
	type: string;
}

interface DraftInsightData {
	crawlerInsights: CrawlerInsight[];
	durations: {agent: number; crawler: number};
	results: Result[];
}

function isMapped(value: unknown): boolean {
	if (!value || typeof value !== 'object') {
		return false;
	}

	if ((value as {type?: string}).type === 'Mapped') {
		return true;
	}

	return Object.values(value).some(isMapped);
}

async function getItemIds() {
	const response = await fetch(
		`${window.location.origin}/o/headless-admin-site/v1.0/sites/${config.siteExternalReferenceCode}/page-specifications/${config.layoutExternalReferenceCode}`
	);

	if (!response.ok) {
		throw new Error(
			`Unable to get the draft page specification: ${response.status}`
		);
	}

	const pageSpecification: PageSpecification = await response.json();

	const mappedItemIds: string[] = [];
	const pageItemIds: string[] = [];

	const addItemIds = (pageElement: PageElement) => {
		pageItemIds.push(pageElement.externalReferenceCode);

		pageElement.pageElementDefinition?.fragmentInstance?.fragmentEditableElements?.forEach(
			(fragmentEditableElement) => {
				if (
					isMapped(
						fragmentEditableElement.fragmentEditableElementValue
					)
				) {
					mappedItemIds.push(
						`${pageElement.externalReferenceCode}:${fragmentEditableElement.id}`
					);
				}
			}
		);

		pageElement.pageElements?.forEach(addItemIds);
	};

	pageSpecification.pageExperiences.forEach((pageExperience) =>
		pageExperience.pageElements?.forEach(addItemIds)
	);

	return {mappedItemIds, pageItemIds};
}

export default function AEOAndSEOCrawlerSidebar() {
	const [data, setData] = useState<DraftInsightData | null>(null);
	const [error, setError] = useState<string | null>(null);
	const [loading, setLoading] = useState(false);

	const languageId = useSelector(selectLanguageId);
	const layoutData = useSelector((state) => state.layoutData);
	const selectItem = useSelectItem();

	const scan = async () => {
		setData(null);
		setError(null);
		setLoading(true);

		try {
			const previewURL = new URL(
				config.getIframeContentURL,
				window.location.origin
			);

			const previewResponse = await fetch(previewURL.toString());

			if (!previewResponse.ok) {
				throw new Error(
					`Unable to render the draft: ${previewResponse.status}`
				);
			}

			const html = await previewResponse.text();

			const {mappedItemIds, pageItemIds} = await getItemIds();

			previewURL.search = '';

			setData(
				await postDraftInsight<DraftInsightData>({
					html,
					languageId,
					mappedItemIds,
					pageItemIds,
					url: previewURL.toString(),
				})
			);
		}
		catch (error) {
			setError(
				error instanceof RequestTooLargeError
					? error.message
					: Liferay.Language.get('an-unexpected-error-occurred')
			);
		}
		finally {
			setLoading(false);
		}
	};

	const showOnPage = (instance: Instance) => {
		const [layoutItemId, editableId] = instance.itemId.split(':');

		const item = layoutData.items[layoutItemId];

		if (!item) {
			return;
		}

		if (editableId && isFragment(item)) {
			selectItem(`${item.config.fragmentEntryLinkId}-${editableId}`, {
				itemType: ITEM_TYPES.editable,
				origin: ITEM_ACTIVATION_ORIGINS.sidebar,
			});
		}
		else {
			selectItem(layoutItemId, {
				itemType: ITEM_TYPES.layoutDataItem,
				origin: ITEM_ACTIVATION_ORIGINS.sidebar,
			});
		}
	};

	const crawlerInsights = data?.crawlerInsights.filter(
		(crawlerInsight) => crawlerInsight.pageURLs.length
	);
	const findingResults = data?.results.filter(
		(result) => result.status === 'finding'
	);
	const otherResults = data?.results.filter(
		(result) => result.status !== 'finding'
	);

	return (
		<>
			<SidebarPanelHeader>
				{Liferay.Language.get('aeo-and-seo-studio')}
			</SidebarPanelHeader>

			<div className="overflow-auto px-3">
				<ClayButton
					className="mb-3"
					disabled={loading}
					displayType="secondary"
					onClick={scan}
					size="sm"
				>
					{Liferay.Language.get('scan')}
				</ClayButton>

				{loading && <ClayLoadingIndicator size="sm" />}

				{error && <ClayAlert displayType="danger">{error}</ClayAlert>}

				{data && (
					<p className="small text-secondary">
						{sub(
							Liferay.Language.get('crawler-x-ms-agent-x-ms'),
							data.durations.crawler,
							data.durations.agent
						)}
					</p>
				)}

				{findingResults && !findingResults.length && (
					<p className="text-secondary">
						{Liferay.Language.get('no-issues-were-found')}
					</p>
				)}

				{findingResults?.map((result) => (
					<div className="mb-3" key={result.type}>
						<p className="font-weight-semi-bold mb-1">
							{result.title}
						</p>

						{result.instances?.map((instance) => (
							<div
								className="border-top py-2"
								key={instance.itemId}
							>
								<p className="font-weight-semi-bold mb-1">
									{instance.current}
								</p>

								<p className="mb-1">{instance.reason}</p>

								{instance.proposedFix && (
									<p className="mb-1">
										{sub(
											Liferay.Language.get(
												'suggestion-x'
											),
											instance.proposedFix.value
										)}
									</p>
								)}

								<ClayButton
									displayType="link"
									onClick={() => showOnPage(instance)}
									size="sm"
								>
									{Liferay.Language.get('show-on-page')}
								</ClayButton>
							</div>
						))}
					</div>
				))}

				{!!crawlerInsights?.length && (
					<div className="border-top mb-3 pt-3">
						<p className="font-weight-semi-bold mb-2">
							{Liferay.Language.get('crawler-insights')}
						</p>

						{crawlerInsights.map((crawlerInsight) => (
							<p
								className="mb-1"
								key={crawlerInsight.externalReferenceCode}
							>
								{`${crawlerInsight.externalReferenceCode} (${crawlerInsight.classification})`}
							</p>
						))}
					</div>
				)}

				{!!otherResults?.length && (
					<div className="border-top mb-3 pt-3">
						<p className="font-weight-semi-bold mb-2 text-secondary">
							{Liferay.Language.get(
								'checks-that-passed-or-do-not-apply'
							)}
						</p>

						{otherResults.map((result) => (
							<div className="mb-2" key={result.type}>
								<p className="mb-0">{result.title}</p>

								{result.status === 'not-evaluated' &&
									result.reason && (
										<p className="mb-0 text-secondary">
											{result.reason}
										</p>
									)}
							</div>
						))}
					</div>
				)}
			</div>
		</>
	);
}
