'use client';

import { runWithCleanup } from '@/utils/runWithCleanup';
import { useState, type FC } from 'react';
import { useRouter } from 'next/navigation';
import { Box, Button, Card, CardContent, Chip, InputAdornment, Stack, Typography, useMediaQuery } from '@mui/material';
import TextField from '@/components/shared/aiTextField/aiTextField';
import {
	Add as AddIcon,
	Close as CloseIcon,
	Delete as DeleteIcon,
	Edit as EditIcon,
	Notes as NotesIcon,
	Search as SearchIcon,
	Visibility as VisibilityIcon,
} from '@mui/icons-material';
import { GridColDef, GridFilterModel, GridLogicOperator, GridRenderCellParams } from '@mui/x-data-grid';
import type { PaginationResponseType, SessionProps } from '@/types/_initTypes';
import type { ReservationClass } from '@/models/classes';
import Styles from '@/styles/dashboard/dashboard.module.sass';
import NavigationBar from '@/components/layouts/navigationBar/navigationBar';
import PaginatedDataGrid from '@/components/shared/paginatedDataGrid/paginatedDataGrid';
import { useDataGridPagination } from '@/components/shared/paginatedDataGrid/useDataGridPagination';
import ActionModals from '@/components/htmlElements/modals/actionModal/actionModals';
import { Protected } from '@/components/layouts/protected/protected';
import MobileActionsMenu from '@/components/shared/mobileActionsMenu/mobileActionsMenu';
import DarkTooltip from '@/components/htmlElements/tooltip/darkTooltip/darkTooltip';
import ChipSelectFilterBar from '@/components/shared/chipSelectFilter/chipSelectFilterBar';
import { extractApiErrorMessage, formatDate } from '@/utils/helpers';
import { PAYMENT_SOURCE_CHIP_COLORS } from '@/utils/rawData';
import { RESERVATIONS_ADD, RESERVATIONS_EDIT, RESERVATIONS_VIEW } from '@/utils/routes';
import { useLanguage, useToast } from '@/utils/hooks';
import {
	useBulkDeleteReservationsMutation,
	useDeleteReservationMutation,
	useGetApartmentsQuery,
	useGetReservationsListQuery,
} from '@/store/services/reservation';
import { useInitAccessToken } from '@/contexts/InitContext';
import { createDateRangeFilterOperator } from '@/components/shared/dateRangeFilter/dateRangeFilterOperator';
import { createNumericFilterOperators } from '@/components/shared/numericFilter/numericFilterOperator';
import { createDropdownFilterOperators } from '@/components/shared/dropdownFilter/dropdownFilter';

const normalizeNotes = (notes: string | null | undefined) => notes?.trim() ?? '';

const getNotesPreview = (notes: string) => {
	const collapsedNotes = notes.replace(/\s+/g, ' ').trim();
	if (!collapsedNotes) return '';

	const words = collapsedNotes.split(' ');
	return words.length <= 2 ? collapsedNotes : `${words.slice(0, 2).join(' ')}…`;
};

const renderNotesTooltip = (notes: string) => (
	<Box
		sx={{
			maxWidth: 320,
			whiteSpace: 'pre-line',
			wordBreak: 'break-word',
		}}
	>
		{notes}
	</Box>
);

const ReservationsListClient: FC<SessionProps> = ({ session }) => {
	const router = useRouter();
	const { onSuccess, onError } = useToast();
	const { t } = useLanguage();
	const token = useInitAccessToken(session);
	const isCardView = useMediaQuery('(max-width:1100px)');

	const { data: apartments } = useGetApartmentsQuery(undefined, { skip: !token });

	const [paginationModel, setPaginationModel, sorting] = useDataGridPagination();
	const [searchTerm, setSearchTerm] = useState('');
	const [filterModel, setFilterModel] = useState<GridFilterModel>({
		items: [],
		logicOperator: GridLogicOperator.And,
	});
	const [customFilterParams, setCustomFilterParams] = useState<Record<string, string>>({});
	const [chipFilterParams, setChipFilterParams] = useState<Record<string, string>>({});

	const [showDeleteModal, setShowDeleteModal] = useState(false);
	const [selectedId, setSelectedId] = useState<number | null>(null);
	const [selectedIds, setSelectedIds] = useState<number[]>([]);
	const [showBulkDeleteModal, setShowBulkDeleteModal] = useState(false);

	const {
		data: rawData,
		isLoading,
		isError,
		error,
		refetch,
	} = useGetReservationsListQuery(
		{
			with_pagination: true,
			page: paginationModel.page + 1,
			pageSize: paginationModel.pageSize,
			ordering: sorting.ordering,
			search: searchTerm,
			...customFilterParams,
			...chipFilterParams,
		},
		{ skip: !token },
	);

	const data = rawData as PaginationResponseType<ReservationClass> | undefined;

	const guestNameOptions = (() => {
		const nameMap = new Map<string, string>();
		(data?.results ?? []).forEach((r) => {
			if (r.guest_name) nameMap.set(r.guest_name, r.guest_name);
		});
		return Array.from(nameMap.values()).map((name) => ({ value: name, label: name }));
	})();

	const [deleteReservation] = useDeleteReservationMutation();
	const [bulkDeleteReservations] = useBulkDeleteReservationsMutation();

	const deleteHandler = async () => {
		await runWithCleanup(
			async () => {
				try {
					await deleteReservation({ id: selectedId! }).unwrap();
					onSuccess(t.reservations.reservationDeletedSuccess);
					refetch();
				} catch (err) {
					onError(extractApiErrorMessage(err, t.reservations.reservationDeleteError));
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
					await bulkDeleteReservations({ ids: selectedIds }).unwrap();
					onSuccess(t.reservations.bulkReservationsDeletedSuccess(selectedIds.length));
				} catch (err) {
					onError(extractApiErrorMessage(err, t.reservations.bulkReservationsDeleteError));
				}
			},
			() => {
				setSelectedIds([]);
				setShowBulkDeleteModal(false);
				refetch();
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
		{ text: t.common.delete, active: true, onClick: deleteHandler, icon: <DeleteIcon />, color: '#D32F2F' },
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
			text: t.reservations.deleteBtnCount(selectedIds.length),
			active: true,
			onClick: bulkDeleteHandler,
			icon: <DeleteIcon />,
			color: '#D32F2F',
		},
	];

	const chipFilters = [
		{
			key: 'apartment',
			label: t.reservations.apartment,
			paramName: 'apartment',
			options: (apartments ?? []).map((a) => ({ id: String(a.id), nom: a.nom })),
		},
		{
			key: 'payment_source',
			label: t.reservations.columnSource,
			paramName: 'payment_source',
			options: [
				{ id: 'Booking', nom: 'Booking' },
				{ id: 'Airbnb', nom: 'Airbnb' },
				{ id: 'Cash', nom: t.rawData.paymentSources.cash },
				{ id: 'Bank', nom: t.rawData.paymentSources.bankTransfer },
			],
		},
	];

	const columns: GridColDef[] = [
		{
			field: 'apartment_nom',
			valueFormatter: (value: string | null) => value ?? '—',
			headerName: t.reservations.columnAppartment,
			flex: 0.8,
			minWidth: 100,
			filterable: false,
			renderCell: (params: GridRenderCellParams<ReservationClass>) => (
				<DarkTooltip title={params.value ?? ''}>
					<Chip label={params.value ?? '—'} size="small" variant="outlined" sx={{ maxWidth: 110 }} />
				</DarkTooltip>
			),
		},
		{
			field: 'guest_name',
			headerName: t.reservations.columnClient,
			flex: 1.4,
			minWidth: 130,
			filterOperators: createDropdownFilterOperators(
				guestNameOptions,
				t.reservations.allClients,
				undefined,
				t.filters.is,
			),
			renderCell: (params: GridRenderCellParams<ReservationClass>) => (
				<DarkTooltip title={params.value}>
					<Typography variant="body2" noWrap>
						{params.value}
					</Typography>
				</DarkTooltip>
			),
		},
		{
			field: 'check_in',
			valueFormatter: (value: string | null) => formatDate(value),
			headerName: t.reservations.columnCheckIn,
			flex: 0.9,
			minWidth: 110,
			filterOperators: createDateRangeFilterOperator(t.filters.between),
			renderCell: (params: GridRenderCellParams<ReservationClass>) => (
				<DarkTooltip title={formatDate(params.value as string)}>
					<Typography variant="body2" noWrap>
						{formatDate(params.value as string)}
					</Typography>
				</DarkTooltip>
			),
		},
		{
			field: 'check_out',
			valueFormatter: (value: string | null) => formatDate(value),
			headerName: t.reservations.columnCheckOut,
			flex: 0.9,
			minWidth: 110,
			filterOperators: createDateRangeFilterOperator(t.filters.between),
			renderCell: (params: GridRenderCellParams<ReservationClass>) => (
				<DarkTooltip title={formatDate(params.value as string)}>
					<Typography variant="body2" noWrap>
						{formatDate(params.value as string)}
					</Typography>
				</DarkTooltip>
			),
		},
		{
			field: 'nights',
			valueFormatter: (value: number | null) => value ?? '—',
			headerName: t.reservations.columnNights,
			flex: 0.5,
			minWidth: 70,
			filterOperators: createNumericFilterOperators(),
			renderCell: (params: GridRenderCellParams<ReservationClass>) => (
				<Typography variant="body2">{params.value ?? '—'}</Typography>
			),
		},
		{
			field: 'amount',
			valueFormatter: (value: string | number) => Number(value).toLocaleString('fr-MA') + ' MAD',
			headerName: t.reservations.columnAmount,
			flex: 0.9,
			minWidth: 110,
			filterOperators: createNumericFilterOperators(),
			renderCell: (params: GridRenderCellParams<ReservationClass>) => (
				<DarkTooltip title={`${Number(params.value).toLocaleString('fr-MA')} MAD`}>
					<Typography variant="body2" noWrap>
						{Number(params.value).toLocaleString('fr-MA')} MAD
					</Typography>
				</DarkTooltip>
			),
		},
		{
			field: 'payment_source',
			headerName: t.reservations.columnSource,
			flex: 0.8,
			minWidth: 100,
			filterable: false,
			renderCell: (params: GridRenderCellParams<ReservationClass>) => {
				const source = params.value as string;
				return (
					<DarkTooltip title={source}>
						<Chip
							label={source}
							size="small"
							color={PAYMENT_SOURCE_CHIP_COLORS[source] ?? 'default'}
							variant="outlined"
						/>
					</DarkTooltip>
				);
			},
		},
		{
			field: 'notes',
			valueFormatter: (value: string | null) => normalizeNotes(value) || '—',
			headerName: t.reservations.notes,
			flex: 0.9,
			minWidth: 130,
			sortable: false,
			filterable: false,
			renderCell: (params: GridRenderCellParams<ReservationClass>) => {
				const notes = normalizeNotes(params.row.notes);
				if (!notes) {
					return (
						<Typography variant="body2" color="text.disabled">
							—
						</Typography>
					);
				}

				return (
					<DarkTooltip title={renderNotesTooltip(notes)}>
						<Chip
							icon={<NotesIcon fontSize="small" />}
							label={getNotesPreview(notes)}
							size="small"
							variant="outlined"
							sx={{
								maxWidth: '100%',
								'& .MuiChip-label': {
									overflow: 'hidden',
									textOverflow: 'ellipsis',
								},
							}}
						/>
					</DarkTooltip>
				);
			},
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
						onClick: () => router.push(RESERVATIONS_VIEW(params.row.id)),
						color: 'info' as const,
					},
					{
						label: t.common.edit,
						icon: <EditIcon />,
						onClick: () => router.push(RESERVATIONS_EDIT(params.row.id)),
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
			<NavigationBar title={t.reservations.reservationsList}>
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
							}}
						>
							<Button
								variant="contained"
								onClick={() => router.push(RESERVATIONS_ADD)}
								startIcon={<AddIcon fontSize="small" />}
								sx={{
									whiteSpace: 'nowrap',
									px: { xs: 1.5, sm: 2, md: 3 },
									py: { xs: 0.8, sm: 1, md: 1 },
									fontSize: { xs: '0.85rem', sm: '0.9rem', md: '1rem' },
								}}
							>
								{t.reservations.newReservation}
							</Button>
							{selectedIds.length > 0 && (
								<Button
									variant="outlined"
									color="error"
									onClick={() => setShowBulkDeleteModal(true)}
									startIcon={<DeleteIcon fontSize="small" />}
									sx={{ whiteSpace: 'nowrap' }}
								>
									{t.reservations.deleteBtnCount(selectedIds.length)}
								</Button>
							)}
						</Box>

						{isError ? (
							<Box
								sx={{
									display: 'flex',
									flexDirection: 'column',
									alignItems: 'center',
									justifyContent: 'center',
									py: 8,
									gap: 2,
								}}
							>
								<Typography
									variant="h6"
									sx={{
										color: 'text.secondary',
										textAlign: 'center',
									}}
								>
									{t.reservations.loadError}
								</Typography>
								<Typography
									variant="body2"
									sx={{
										color: 'error.main',
										textAlign: 'center',
									}}
								>
									{(error as { data?: { message?: string } })?.data?.message ?? t.reservations.networkError}
								</Typography>
								<Button variant="outlined" onClick={() => refetch()}>
									{t.common.retry}
								</Button>
							</Box>
						) : (
							<>
								<ChipSelectFilterBar filters={chipFilters} onFilterChange={setChipFilterParams} columns={1} />
								{isCardView ? (
									<Stack spacing={2}>
										<TextField
											size="small"
											placeholder={t.dataGrid.searchPlaceholder}
											value={searchTerm}
											onChange={(e) => setSearchTerm(e.target.value)}
											slotProps={{
												input: {
													startAdornment: (
														<InputAdornment position="start">
															<SearchIcon fontSize="small" />
														</InputAdornment>
													),
												},
											}}
										/>
										{(data?.results ?? []).map((reservation) => (
											<Card key={reservation.id} elevation={1}>
												<CardContent>
													<Stack spacing={1.5}>
														{(() => {
															const notes = normalizeNotes(reservation.notes);
															return notes ? (
																<DarkTooltip title={renderNotesTooltip(notes)}>
																	<Chip
																		icon={<NotesIcon fontSize="small" />}
																		label={getNotesPreview(notes)}
																		size="small"
																		variant="outlined"
																		sx={{ alignSelf: 'flex-start', maxWidth: '100%' }}
																	/>
																</DarkTooltip>
															) : null;
														})()}
														<Stack
															direction="row"
															sx={{ justifyContent: 'space-between', gap: 1, alignItems: 'flex-start' }}
														>
															<Stack spacing={1} sx={{ minWidth: 0 }}>
																<DarkTooltip title={reservation.apartment_nom ?? ''}>
																	<Chip
																		label={reservation.apartment_nom ?? '—'}
																		size="small"
																		variant="outlined"
																		sx={{ width: 'fit-content', maxWidth: '100%' }}
																	/>
																</DarkTooltip>
																<DarkTooltip title={reservation.guest_name}>
																	<Typography variant="subtitle2" noWrap>
																		{reservation.guest_name}
																	</Typography>
																</DarkTooltip>
															</Stack>
															<Chip
																label={reservation.payment_source}
																size="small"
																color={PAYMENT_SOURCE_CHIP_COLORS[String(reservation.payment_source)] ?? 'default'}
																variant="outlined"
															/>
														</Stack>
														<Stack direction="row" sx={{ justifyContent: 'space-between', gap: 2 }}>
															<Typography variant="body2" color="text.secondary">
																{t.reservations.columnCheckIn}: {formatDate(reservation.check_in)}
															</Typography>
															<Typography variant="body2" color="text.secondary">
																{t.reservations.columnCheckOut}: {formatDate(reservation.check_out)}
															</Typography>
														</Stack>
														<Stack direction="row" sx={{ justifyContent: 'space-between', gap: 2 }}>
															<Typography variant="body2">
																{t.reservations.columnNights}: {reservation.nights ?? '—'}
															</Typography>
															<Typography variant="body2" sx={{ fontWeight: 600 }}>
																{Number(reservation.amount).toLocaleString('fr-MA')} MAD
															</Typography>
														</Stack>
														<Stack direction="row" spacing={1} sx={{ flexWrap: 'wrap' }}>
															<Button
																size="small"
																variant="outlined"
																onClick={() => router.push(RESERVATIONS_VIEW(reservation.id))}
															>
																{t.common.view}
															</Button>
															<Button
																size="small"
																variant="outlined"
																onClick={() => router.push(RESERVATIONS_EDIT(reservation.id))}
															>
																{t.common.edit}
															</Button>
															<Button
																size="small"
																variant="outlined"
																color="error"
																onClick={() => {
																	setSelectedId(reservation.id);
																	setShowDeleteModal(true);
																}}
															>
																{t.common.delete}
															</Button>
														</Stack>
													</Stack>
												</CardContent>
											</Card>
										))}
									</Stack>
								) : (
									<PaginatedDataGrid
										data={data}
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
								)}
							</>
						)}

						{showDeleteModal && (
							<ActionModals
								title={t.reservations.deleteReservation}
								body={t.reservations.deleteReservationConfirm}
								actions={deleteModalActions}
								onClose={() => setShowDeleteModal(false)}
							/>
						)}

						{showBulkDeleteModal && (
							<ActionModals
								title={t.reservations.bulkDeleteReservations(selectedIds.length)}
								body={t.reservations.bulkDeleteReservationsConfirm}
								actions={bulkDeleteModalActions}
								onClose={() => setShowBulkDeleteModal(false)}
							/>
						)}
					</>
				</Protected>
			</NavigationBar>
		</Stack>
	);
};

export default ReservationsListClient;
