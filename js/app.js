// Global variables
let qrcodes = [];
let scanner = null;
let scannerActive = false;

// Tab switching
function showTab(tabName) {
    // Hide all tabs
    document.querySelectorAll('.tab-content').forEach(tab => {
        tab.classList.add('d-none');
    });

    // Remove active class from all nav links
    document.querySelectorAll('.nav-link').forEach(link => {
        link.classList.remove('active');
    });

    // Show selected tab
    document.getElementById(tabName).classList.remove('d-none');

    // Add active class to clicked nav link
    event.target.closest('.nav-link').classList.add('active');

    // Initialize scanner if switching to scanner tab
    if (tabName === 'scanner' && !scannerActive) {
        initializeScanner();
    }
}

// Sync input and slider
document.addEventListener('DOMContentLoaded', function() {
    const ticketCount = document.getElementById('ticketCount');
    const ticketSlider = document.getElementById('ticketSlider');
    const countHint = document.getElementById('countHint');

    if (ticketCount && ticketSlider) {
        ticketCount.addEventListener('change', function() {
            let value = Math.max(1, Math.min(50, parseInt(this.value) || 1));
            this.value = value;
            ticketSlider.value = value;
            countHint.textContent = value + '/50';
        });

        ticketSlider.addEventListener('input', function() {
            ticketCount.value = this.value;
            countHint.textContent = this.value + '/50';
        });
    }
});

// Generate QR Codes
async function generateQRCodes() {
    const count = parseInt(document.getElementById('ticketCount').value);
    
    if (count < 1 || count > 50) {
        showMessage('Please enter a number between 1 and 50', 'danger');
        return;
    }

    const generateBtn = document.getElementById('generateBtn');
    generateBtn.disabled = true;
    generateBtn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Generating...';

    try {
        const response = await fetch('https://c-api.infinityfree.me/generate-tickets.php', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
            },
            body: JSON.stringify({ count: count })
        });

        const data = await response.json();

        if (data.success) {
            qrcodes = data.tickets;
            displayQRCodes();
            showMessage(`Successfully generated ${count} QR codes!`, 'success');
            document.getElementById('downloadSection').classList.remove('d-none');
        } else {
            showMessage(data.message || 'Error generating QR codes', 'danger');
        }
    } catch (error) {
        showMessage('Error connecting to server: ' + error.message, 'danger');
        console.error(error);
    } finally {
        generateBtn.disabled = false;
        generateBtn.innerHTML = '<i class="fas fa-magic"></i> Generate QR Codes';
    }
}

// Display QR Codes
function displayQRCodes() {
    const container = document.getElementById('qrcodesContainer');
    const grid = document.getElementById('qrcodesGrid');
    const count = document.getElementById('qrcodeCount');

    container.innerHTML = '';
    count.textContent = qrcodes.length;

    qrcodes.forEach((ticket, index) => {
        const col = document.createElement('div');
        col.className = 'col-md-6 col-lg-4 col-xl-3';

        const item = document.createElement('div');
        item.className = 'qrcode-item';

        // Generate QR code
        const qrWrapper = document.createElement('div');
        qrWrapper.className = 'qrcode-wrapper';
        qrWrapper.id = `qr-${ticket.uuid}`;

        const qrUrl = `${window.location.origin}/t-app/ticket/${ticket.serial}`;
        new QRCode(qrWrapper, {
            text: qrUrl,
            width: 200,
            height: 200,
            colorDark: '#000000',
            colorLight: '#ffffff',
            correctLevel: QRCode.CorrectLevel.H
        });

        const serial = document.createElement('p');
        serial.className = 'ticket-serial';
        serial.textContent = ticket.serial;

        const uuid = document.createElement('p');
        uuid.className = 'ticket-uuid';
        uuid.textContent = ticket.uuid.substring(0, 8) + '...';

        const downloadBtn = document.createElement('button');
        downloadBtn.className = 'btn btn-primary btn-sm w-100';
        downloadBtn.innerHTML = '<i class="fas fa-download"></i> Download';
        downloadBtn.onclick = () => downloadQRCode(ticket);

        item.appendChild(qrWrapper);
        item.appendChild(serial);
        item.appendChild(uuid);
        item.appendChild(downloadBtn);
        col.appendChild(item);
        container.appendChild(col);
    });

    grid.classList.remove('d-none');
}

// Download single QR Code
function downloadQRCode(ticket) {
    const qrElement = document.getElementById(`qr-${ticket.uuid}`);
    const canvas = qrElement.querySelector('canvas');
    
    if (canvas) {
        const url = canvas.toDataURL('image/jpeg');
        const link = document.createElement('a');
        link.href = url;
        link.download = `ticket_${ticket.serial}.jpg`;
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
    }
}

// Download all QR Codes as ZIP
async function downloadAllQRCodes() {
    if (qrcodes.length === 0) {
        showMessage('No QR codes to download', 'warning');
        return;
    }

    const zip = new JSZip();
    let completed = 0;

    qrcodes.forEach((ticket) => {
        const qrElement = document.getElementById(`qr-${ticket.uuid}`);
        const canvas = qrElement.querySelector('canvas');
        
        if (canvas) {
            const url = canvas.toDataURL('image/jpeg');
            const base64data = url.split(',')[1];
            zip.file(`ticket_${ticket.serial}.jpg`, base64data, { base64: true });
            completed++;
        }
    });

    if (completed > 0) {
        zip.generateAsync({ type: 'blob' }).then(function(content) {
            saveAs(content, `qr_tickets_${new Date().getTime()}.zip`);
        });
    }
}

// Initialize QR Scanner
function initializeScanner() {
    if (scannerActive) return;

    scanner = new Html5Qrcode('qr-reader');
    
    const config = {
        fps: 10,
        qrbox: { width: 250, height: 250 },
        aspectRatio: 1.0
    };

    Html5Qrcode.getCameras().then(devices => {
        if (devices && devices.length) {
            const cameraId = devices[0].id;
            
            scanner.start(
                cameraId,
                config,
                (decodedText) => {
                    handleScanResult(decodedText);
                },
                (errorMessage) => {
                    // Ignore errors during scanning
                }
            ).catch(err => {
                showMessage('Camera access denied or not available', 'danger');
                console.error('Scanner error:', err);
            });

            scannerActive = true;
        } else {
            showMessage('No camera found on this device', 'danger');
        }
    }).catch(err => {
        showMessage('Error accessing camera: ' + err, 'danger');
    });
}

// Handle scan result
async function handleScanResult(qrValue) {
    try {
        const serial = extractSerialFromQR(qrValue);
        document.getElementById('scannedSerial').textContent = serial;
        document.getElementById('scanResult').classList.remove('d-none');
        
        // Stop scanner temporarily
        if (scanner) {
            scanner.pause();
        }

        await validateTicket(serial);

        // Resume scanner after 2 seconds
        setTimeout(() => {
            if (scanner) {
                scanner.resume();
            }
        }, 2000);
    } catch (error) {
        showValidationStatus(false, 'Invalid QR code format');
    }
}

// Extract serial from QR value
function extractSerialFromQR(qrValue) {
    const match = qrValue.match(/ticket\/(.+?)(?:\?|$)/);
    if (match && match[1]) {
        return match[1];
    }
    throw new Error('Invalid QR format');
}

// Validate ticket
async function validateTicket(serial) {
    try {
        const response = await fetch('https://c-api.infinityfree.me/validate-ticket.php', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
            },
            body: JSON.stringify({ serial: serial })
        });

        const data = await response.json();

        if (data.success) {
            showValidationStatus(true, data.message, data.ticket);
        } else {
            showValidationStatus(false, data.message, data.ticket);
        }
    } catch (error) {
        showValidationStatus(false, 'Error connecting to server: ' + error.message);
    }
}

// Validate manual ticket entry
async function validateManualTicket() {
    const serial = document.getElementById('manualSerial').value.trim();
    
    if (!serial) {
        showValidationStatus(false, 'Please enter a ticket serial');
        return;
    }

    const validateBtn = document.getElementById('validateBtn');
    validateBtn.disabled = true;
    validateBtn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Validating...';

    await validateTicket(serial);
    
    document.getElementById('manualSerial').value = '';
    validateBtn.disabled = false;
    validateBtn.innerHTML = '<i class="fas fa-check"></i> Validate';
}

// Show validation status
function showValidationStatus(success, message, ticket = null) {
    const statusDiv = document.getElementById('validationStatus');
    statusDiv.className = success ? 'alert alert-success' : 'alert alert-danger';
    statusDiv.classList.remove('d-none');

    let html = `<h5>${success ? '✓ Valid Ticket' : '✗ Invalid Ticket'}</h5>`;
    html += `<p class="mb-0">${message}</p>`;

    if (ticket) {
        html += `
            <div class="ticket-details">
                <p><strong>UUID:</strong> ${ticket.uuid}</p>
                <p><strong>Generated:</strong> ${new Date(ticket.time_generated).toLocaleString()}</p>
                ${ticket.time_validated ? `<p><strong>Validated:</strong> ${new Date(ticket.time_validated).toLocaleString()}</p>` : ''}
                <p><strong>Status:</strong> ${ticket.is_used ? 'Already Used' : 'First Time Scan'}</p>
            </div>
        `;
    }

    statusDiv.innerHTML = html;
}

// Show message
function showMessage(message, type = 'info') {
    const messageDiv = document.getElementById('message');
    messageDiv.className = `alert alert-${type}`;
    messageDiv.textContent = message;
    messageDiv.classList.remove('d-none');

    // Auto-hide after 5 seconds
    setTimeout(() => {
        messageDiv.classList.add('d-none');
    }, 5000);
}

// Cleanup on page unload
window.addEventListener('beforeunload', () => {
    if (scanner && scannerActive) {
        scanner.stop().catch(err => console.log('Scanner stop error:', err));
    }
});
