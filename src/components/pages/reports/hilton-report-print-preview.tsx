'use client';

import { useRef, useState } from 'react';
import { Box, Button, Dialog, DialogActions, DialogContent, DialogTitle } from '@mui/material';
import PrintIcon from '@mui/icons-material/Print';

interface HiltonReportPrintPreviewProps {
	title: string;
	html: string;
	closeLabel: string;
	printLabel: string;
	onClose: () => void;
}

const HiltonReportPrintPreview = ({ title, html, closeLabel, printLabel, onClose }: HiltonReportPrintPreviewProps) => {
	const [printPreviewLoaded, setPrintPreviewLoaded] = useState(false);
	const printFrame = useRef<HTMLIFrameElement>(null);

	return (
		<Dialog
			open
			onClose={onClose}
			fullWidth
			maxWidth="lg"
			slotProps={{ paper: { sx: { height: '90dvh' } } }}
		>
			<DialogTitle>{title}</DialogTitle>
			<DialogContent dividers sx={{ display: 'flex', p: 0 }}>
				<Box
					component="iframe"
					ref={printFrame}
					title={title}
					srcDoc={html}
					sandbox="allow-same-origin allow-modals"
					onLoad={() => setPrintPreviewLoaded(true)}
					sx={{ flex: 1, minWidth: 0, border: 0 }}
				/>
			</DialogContent>
			<DialogActions>
				<Button onClick={onClose}>{closeLabel}</Button>
				<Button
					variant="contained"
					disabled={!printPreviewLoaded}
					startIcon={<PrintIcon />}
					onClick={() => printFrame.current?.contentWindow?.print()}
				>
					{printLabel}
				</Button>
			</DialogActions>
		</Dialog>
	);
};

export default HiltonReportPrintPreview;
