'use client';

import { runWithCleanup } from '@/utils/runWithCleanup';
import { useState, type FC } from 'react';
import { useRouter } from 'next/navigation';
import { Box, Button, Chip, Stack, Typography } from '@mui/material';
import {
	Add as AddIcon,
	Close as CloseIcon,
	Delete as DeleteIcon,
	Edit as EditIcon,
	Visibility as VisibilityIcon,
} from '@mui/icons-material';
import { GridColDef, GridFilterModel, GridLogicOperator, GridRenderCellParams } from '@mui/x-data-grid';
import type { SessionProps } from '@/types/_initTypes';
import type { LocalListType } from '@/types/localTypes';
import Styles from '@/styles/dashboard/dashboard.module.sass';
import NavigationBar from '@/components/layouts/navigationBar/navigationBar';
import PaginatedDataGrid from '@/components/shared/paginatedDataGrid/paginatedDataGrid';
import { useDataGridPagination } from '@/components/shared/paginatedDataGrid/useDataGridPagination';
import ActionModals from '@/components/htmlElements/modals/actionModal/actionModals';
import { Protected } from '@/components/layouts/protected/protected';
import MobileActionsMenu from '@/components/shared/mobileActionsMenu/mobileActionsMenu';
import DarkTooltip from '@/components/htmlElements/tooltip/darkTooltip/darkTooltip';
import ChipSelectFilterBar from '@/components/shared/chipSelectFilter/chipSelectFilterBar';
import { createNumericFilterOperators } from '@/components/shared/numericFilter/numericFilterOperator';
import { extractApiErrorMessage } from '@/utils/helpers';
import { LOCAUX_ADD, LOCAUX_EDIT, LOCAUX_VIEW } from '@/utils/routes';
import { useLanguage, useToast } from '@/utils/hooks';
import {
	useBulkDeleteLocauxMutation,
	useDeleteLocalMutation,
	useGetBuildingsQuery,
	useGetLocauxListQuery,
} from '@/store/services/reservation';
import { useInitAccessToken } from '@/contexts/InitContext';
import type { ChipColor } from '@/utils/rawData';
import { LOCAL_TYPE_LABEL_KEYS, TYPE_LOCAL_CHIP_COLORS } from '@/utils/rawData';

const LocauxListClient: FC<SessionProps> = ({ session }) => {
	const router = useRouter();
	const { t } = useLanguage();
	const { onSuccess, onError } = useToast();
	const token = useInitAccessToken(session);

	const [paginationModel, setPaginationModel, sorting] = useDataGridPagination();
	const [searchTerm, setSearchTerm] = useState('');
	const [filterModel, setFilterModel] = useState<GridFilterModel>({
		items: [],
		logicOperator: GridLogicOperator.And,
	});
	const [chipFilterParams, setChipFilterParams] = useState<Record<string, string>>({});
	const [customFilterParams, setCustomFilterParams] = useState<Record<string, string>>({});

	const { data: locauxRaw, isLoading } = useGetLocauxListQuery({ ordering: sorting.ordering }, { skip: !token });
	const locaux = (Array.isArray(locauxRaw) ? locauxRaw : []) as LocalListType[];
	const { data: buildingsData } = useGetBuildingsQuery(undefined, { skip: !token });

	const [deleteLocal] = useDeleteLocalMutation();
	const [bulkDeleteLocaux] = useBulkDeleteLocauxMutation();

	const [showDeleteModal, setShowDeleteModal] = useState(false);
	const [selectedId, setSelectedId] = useState<number | null>(null);
	const [selectedIds, setSelectedIds] = useState<number[]>([]);
	const [showBulkDeleteModal, setShowBulkDeleteModal] = useState(false);

	const filteredLocaux = (() => {
		let result = locaux;

		const typeParam = chipFilterParams['type_local'];
		if (typeParam) {
			const types = typeParam.split(',');
			result = result.filter((l) => types.includes(l.type_local));
		}

		const locationParam = chipFilterParams['en_location'];
		if (locationParam) {
			const isEnLocation = locationParam === 'true';
			result = result.filter((l) => l.en_location === isEnLocation);
		}

		const buildingParam = chipFilterParams['building'];
		if (buildingParam) {
			const buildingIds = buildingParam.split(',').map(Number);
			result = result.filter((l) => l.building !== null && buildingIds.includes(l.building));
		}

		if (searchTerm.trim()) {
			const term = searchTerm.toLowerCase();
			result = result.filter(
				(l) =>
					l.nom.toLowerCase().includes(term) ||
					l.locataire_nom.toLowerCase().includes(term) ||
					l.adresse.toLowerCase().includes(term),
			);
		}

		if (customFilterParams['prix_achat__gte']) {
			const val = Number(customFilterParams['prix_achat__gte']);
			result = result.filter((l) => Number(l.prix_achat) >= val);
		}
		if (customFilterParams['prix_achat__lte']) {
			const val = Number(customFilterParams['prix_achat__lte']);
			result = result.filter((l) => Number(l.prix_achat) <= val);
		}
		if (customFilterParams['prix_location_mensuel__gte']) {
			const val = Number(customFilterParams['prix_location_mensuel__gte']);
			result = result.filter((l) => Number(l.prix_location_mensuel) >= val);
		}
		if (customFilterParams['prix_location_mensuel__lte']) {
			const val = Number(customFilterParams['prix_location_mensuel__lte']);
			result = result.filter((l) => Number(l.prix_location_mensuel) <= val);
		}

		return result;
	})();

	const paginatedData = (() => {
		const start = paginationModel.page * paginationModel.pageSize;
		return {
			count: filteredLocaux.length,
			results: filteredLocaux.slice(start, start + paginationModel.pageSize),
		};
	})();

	const deleteHandler = async () => {
		await runWithCleanup(
			async () => {
				try {
					await deleteLocal({ id: selectedId! }).unwrap();
					onSuccess(t.locaux.localDeletedSuccess);
				} catch (err) {
					onError(extractApiErrorMessage(err, t.locaux.localDeleteError));
				}
			},
			() => {
				setShowDeleteModal(false);
			},
		);
	};

	const bulkDeleteHandler = async () => {
		await runWithCleanup(
			async () => {
				try {
					await bulkDeleteLocaux({ ids: selectedIds }).unwrap();
					onSuccess(t.locaux.bulkLocauxDeletedSuccess);
					setSelectedIds([]);
				} catch (err) {
					onError(extractApiErrorMessage(err, t.locaux.bulkLocauxDeleteError));
				}
			},
			() => {
				setShowBulkDeleteModal(false);
			},
		);
	};

	const deleteModalActions = [
		{
			text: t.common.cancel,
			active: false,
			onClick: () => setShowDeleteModal(false),
			icon: <CloseIcon />,
			color: '#6B6B6B',
		},
		{
			text: t.common.delete,
			active: true,
			onClick: deleteHandler,
			icon: <DeleteIcon />,
			color: '#D32F2F',
		},
	];

	const bulkDeleteModalActions = [
		{
			text: t.common.cancel,
			active: false,
			onClick: () => setShowBulkDeleteModal(false),
			icon: <CloseIcon />,
			color: '#6B6B6B',
		},
		{
			text: t.common.delete,
			active: true,
			onClick: bulkDeleteHandler,
			icon: <DeleteIcon />,
			color: '#D32F2F',
		},
	];

	const chipFilters = [
		{
			key: 'type_local',
			label: t.common.type,
			paramName: 'type_local',
			options: [
				{ id: 'Bureau', nom: t.rawData.localTypes.office },
				{ id: 'Magasin', nom: t.rawData.localTypes.shop },
			],
		},
		{
			key: 'en_location',
			label: t.common.status,
			paramName: 'en_location',
			options: [
				{ id: 'true', nom: t.common.rented },
				{ id: 'false', nom: t.common.free },
			],
		},
		{
			key: 'building',
			label: t.locaux.residence,
			paramName: 'building',
			options: (buildingsData ?? []).map((b) => ({ id: String(b.id), nom: b.nom })),
		},
	];

	const columns: GridColDef[] = [
		{
			field: 'nom',
			headerName: t.common.name,
			flex: 1.2,
			minWidth: 150,
			renderCell: (params: GridRenderCellParams<LocalListType>) => (
				<DarkTooltip title={params.value ?? ''}>
					<Typography variant="body2" noWrap>
						{params.value}
					</Typography>
				</DarkTooltip>
			),
		},
		{
			field: 'building_nom',
			valueFormatter: (value: string | null) => value || '—',
			headerName: t.locaux.residence,
			flex: 0.8,
			minWidth: 120,
			filterable: false,
			renderCell: (params: GridRenderCellParams<LocalListType>) => (
				<DarkTooltip title={params.value ?? ''}>
					<Typography variant="body2" noWrap>
						{params.value || '—'}
					</Typography>
				</DarkTooltip>
			),
		},
		{
			field: 'type_local',
			valueFormatter: (value: 'Bureau' | 'Magasin') => t.rawData.localTypes[LOCAL_TYPE_LABEL_KEYS[value]] ?? value,
			headerName: t.common.type,
			flex: 0.7,
			minWidth: 100,
			filterable: false,
			renderCell: (params: GridRenderCellParams<LocalListType>) => {
				const type = params.value as 'Bureau' | 'Magasin';
				const label = t.rawData.localTypes[LOCAL_TYPE_LABEL_KEYS[type]] ?? type;
				return (
					<DarkTooltip title={label}>
						<Chip
							label={label}
							size="small"
							color={(TYPE_LOCAL_CHIP_COLORS[type] ?? 'default') as ChipColor}
							variant="outlined"
						/>
					</DarkTooltip>
				);
			},
		},
		{
			field: 'prix_achat',
			valueFormatter: (value: string | number) => Number(value).toLocaleString('fr-MA') + ' MAD',
			headerName: t.locaux.purchasePrice,
			flex: 1,
			minWidth: 120,
			filterOperators: createNumericFilterOperators(),
			renderCell: (params: GridRenderCellParams<LocalListType>) => (
				<DarkTooltip title={`${Number(params.value).toLocaleString('fr-MA')} MAD`}>
					<Typography variant="body2" noWrap>
						{Number(params.value).toLocaleString('fr-MA')} MAD
					</Typography>
				</DarkTooltip>
			),
		},
		{
			field: 'prix_location_mensuel',
			valueFormatter: (value: string | number) => Number(value).toLocaleString('fr-MA') + ' MAD',
			headerName: t.locaux.monthlyRent,
			flex: 1,
			minWidth: 120,
			filterOperators: createNumericFilterOperators(),
			renderCell: (params: GridRenderCellParams<LocalListType>) => (
				<DarkTooltip title={`${Number(params.value).toLocaleString('fr-MA')} MAD`}>
					<Typography variant="body2" noWrap>
						{Number(params.value).toLocaleString('fr-MA')} MAD
					</Typography>
				</DarkTooltip>
			),
		},
		{
			field: 'en_location',
			valueFormatter: (value: boolean) => value ? t.locaux.inRental : t.common.free,
			headerName: t.common.status,
			flex: 0.7,
			minWidth: 100,
			filterable: false,
			renderCell: (params: GridRenderCellParams<LocalListType>) => (
				<Chip
					label={params.value ? t.locaux.inRental : t.common.free}
					size="small"
					color={params.value ? 'success' : 'default'}
					variant="outlined"
				/>
			),
		},
		{
			field: 'locataire_nom',
			valueFormatter: (value: string | null) => value || '—',
			headerName: t.locaux.tenantName,
			flex: 1,
			minWidth: 120,
			renderCell: (params: GridRenderCellParams<LocalListType>) => (
				<DarkTooltip title={params.value ?? ''}>
					<Typography variant="body2" noWrap>
						{params.value || '—'}
					</Typography>
				</DarkTooltip>
			),
		},
		{
			field: 'rentabilite',
			valueFormatter: (value: number | null) => value == null ? '—' : value + '%',
			headerName: t.locaux.profitability,
			flex: 0.8,
			minWidth: 100,
			renderCell: (params: GridRenderCellParams<LocalListType>) => (
				<DarkTooltip title={`${params.value}%`}>
					<Typography variant="body2" noWrap>
						{params.value}%
					</Typography>
				</DarkTooltip>
			),
		},
		{
			field: 'actions',
			headerName: t.common.actions,
			flex: 1.2,
			minWidth: 130,
			sortable: false,
			filterable: false,
			renderCell: (params) => {
				const actions = [
					{
						label: t.common.view,
						icon: <VisibilityIcon />,
						onClick: () => router.push(LOCAUX_VIEW(params.row.id)),
						color: 'info' as const,
					},
					{
						label: t.common.edit,
						icon: <EditIcon />,
						onClick: () => router.push(LOCAUX_EDIT(params.row.id)),
						color: 'primary' as const,
					},
					{
						label: t.common.delete,
						icon: <DeleteIcon />,
						onClick: () => {
							setSelectedId(params.row.id);
							setShowDeleteModal(true);
						},
						color: 'error' as const,
					},
				];
				return <MobileActionsMenu actions={actions} />;
			},
		},
	];

	return (
		<Stack
			direction="column"
			spacing={2}
			className={Styles.flexRootStack}
			sx={{
				mt: '48px',
				overflowX: 'auto',
				overflowY: 'hidden',
			}}
		>
			<NavigationBar title={t.locaux.localsList}>
				<Protected permission="can_view">
					<>
						<Box
							sx={{
								width: '100%',
								display: 'flex',
								justifyContent: 'flex-start',
								gap: 2,
								px: { xs: 1, sm: 2, md: 3 },
								mt: { xs: 1, sm: 2, md: 3 },
								mb: { xs: 1, sm: 2, md: 3 },
								flexWrap: 'wrap',
								alignItems: 'center',
							}}
						>
							<Button
								variant="contained"
								onClick={() => router.push(LOCAUX_ADD)}
								startIcon={<AddIcon fontSize="small" />}
								sx={{
									whiteSpace: 'nowrap',
									px: { xs: 1.5, sm: 2, md: 3 },
									py: { xs: 0.8, sm: 1, md: 1 },
									fontSize: { xs: '0.85rem', sm: '0.9rem', md: '1rem' },
								}}
							>
								{t.locaux.newLocal}
							</Button>
							{selectedIds.length > 0 && (
								<Button
									variant="outlined"
									color="error"
									onClick={() => setShowBulkDeleteModal(true)}
									startIcon={<DeleteIcon fontSize="small" />}
									sx={{ whiteSpace: 'nowrap' }}
								>
									{t.common.delete} ({selectedIds.length})
								</Button>
							)}
						</Box>

						<ChipSelectFilterBar filters={chipFilters} onFilterChange={setChipFilterParams} columns={2} />

						<PaginatedDataGrid
							data={paginatedData}
							isLoading={isLoading}
							columns={columns}
							paginationModel={paginationModel}
							setPaginationModel={setPaginationModel}
							sorting={sorting}
							searchTerm={searchTerm}
							setSearchTerm={setSearchTerm}
							filterModel={filterModel}
							onFilterModelChange={setFilterModel}
							onCustomFilterParamsChange={setCustomFilterParams}
							checkboxSelection
							onSelectionChange={setSelectedIds}
							selectedIds={selectedIds}
						/>

						{showDeleteModal && (
							<ActionModals
								title={t.locaux.deleteLocal}
								body={t.locaux.deleteLocalConfirm}
								actions={deleteModalActions}
							/>
						)}

						{showBulkDeleteModal && (
							<ActionModals
								title={t.locaux.bulkDeleteLocaux}
								body={t.locaux.bulkDeleteLocauxConfirm(selectedIds.length)}
								actions={bulkDeleteModalActions}
							/>
						)}
					</>
				</Protected>
			</NavigationBar>
		</Stack>
	);
};

export default LocauxListClient;
