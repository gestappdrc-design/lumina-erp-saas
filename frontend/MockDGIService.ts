/**
 * 🛡️ Mock DGI Service
 * 
 * Service de simulation de l'API DGI pour le développement et les tests.
 * Intercepte les appels à l'API DGI réelle et retourne des données simulées réalistes.
 * 
 * Usage:
 * 1. Importer ce fichier dans votre application
 * 2. Appeler MockDGIService.enable() pour activer le mode mock
 * 3. Utiliser normalement les fonctions de normalisation
 * 4. Les données DGI seront générées automatiquement
 */

class MockDGIService {
    enabled: boolean;
    config: {
        delay: number;
        successRate: number;
        logRequests: boolean;
    };
    stats: {
        totalRequests: number;
        successCount: number;
        errorCount: number;
    };

    constructor() {
        this.enabled = false;
        this.config = {
            delay: 1000, // Délai simulé en ms
            successRate: 100, // Taux de succès (0-100%)
            logRequests: true // Logger les requêtes
        };
        this.stats = {
            totalRequests: 0,
            successCount: 0,
            errorCount: 0
        };
    }

    /**
     * Activer le mode mock
     */
    enable() {
        this.enabled = true;
        console.log('🛡️ Mock DGI Service ACTIVÉ');
        console.log('✓ Les appels DGI seront interceptés et simulés');
        return this;
    }

    /**
     * Désactiver le mode mock
     */
    disable() {
        this.enabled = false;
        console.log('🛡️ Mock DGI Service DÉSACTIVÉ');
        console.log('✓ Les appels DGI utiliseront la vraie API');
        return this;
    }

    /**
     * Configurer le service
     */
    configure(options) {
        this.config = { ...this.config, ...options };
        console.log('⚙️ Mock DGI configuré:', this.config);
        return this;
    }

    /**
     * Générer un Matricule Fiscal (MeF)
     */
    generateMeF() {
        const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
        let result = 'MEF';
        for (let i = 0; i < 12; i++) {
            result += chars.charAt(Math.floor(Math.random() * chars.length));
        }
        return result;
    }

    /**
     * Générer un Numéro d'Identification (NIM)
     */
    generateNIM() {
        const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
        let result = 'NIM';
        for (let i = 0; i < 12; i++) {
            result += chars.charAt(Math.floor(Math.random() * chars.length));
        }
        return result;
    }

    /**
     * Générer un Code d'Identification Unique DGI
     */
    generateDGICode() {
        const year = new Date().getFullYear();
        const num = Math.floor(Math.random() * 999999).toString().padStart(6, '0');
        return `DGI-TN-${year}-${num}`;
    }

    /**
     * Générer une Signature Électronique
     */
    generateSignature() {
        const chars = 'ABCDEF0123456789';
        let hash = 'SHA256:';
        for (let i = 0; i < 64; i++) {
            hash += chars.charAt(Math.floor(Math.random() * chars.length));
        }
        const timestamp = new Date().toISOString().replace('T', '-').replace(/\.\d+Z/, '');
        return `${hash}\nDGI-SIGNATURE-${timestamp}-VALIDATED-AUTHENTIC`;
    }

    /**
     * Générer un QR Code (données simulées)
     */
    generateQRCode(invoiceData) {
        // Dans une vraie implémentation, ceci générerait un vrai QR code
        // Pour le mock, on retourne un placeholder base64
        const qrData = {
            mef: invoiceData.mef,
            nim: invoiceData.nim,
            reference: invoiceData.reference,
            amount: invoiceData.amount,
            date: invoiceData.date
        };
        
        // QR Code placeholder (1x1 transparent PNG)
        return 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';
    }

    /**
     * Logger une requête
     */
    log(type: string, message: string, data?: any) {
        if (!this.config.logRequests) return;

        const timestamp = new Date().toLocaleString('fr-FR');
        const icon = type === 'success' ? '✓' : type === 'error' ? '✗' : 'ℹ️';
        const style = type === 'success' ? 'color: #48bb78' : type === 'error' ? 'color: #f56565' : 'color: #4299e1';
        
        console.log(`%c[${timestamp}] ${icon} ${message}`, style);
        if (data) {
            console.log(data);
        }
    }

    /**
     * Simuler un délai réseau
     */
    delay(ms = this.config.delay) {
        return new Promise(resolve => setTimeout(resolve, ms));
    }

    /**
     * Déterminer si la requête doit réussir (basé sur le taux de succès)
     */
    shouldSucceed() {
        return Math.random() * 100 < this.config.successRate;
    }

    /**
     * Normaliser une facture (fonction principale)
     */
    async normalizeInvoice(invoiceData) {
        if (!this.enabled) {
            throw new Error('Mock DGI Service non activé. Appelez .enable() d\'abord.');
        }

        this.stats.totalRequests++;
        
        this.log('info', `Normalisation de la facture ${invoiceData.reference}`, {
            invoiceId: invoiceData.id,
            amount: invoiceData.total,
            currency: invoiceData.currency
        });

        // Simuler le délai réseau
        await this.delay();

        // Déterminer si la requête doit réussir
        if (!this.shouldSucceed()) {
            this.stats.errorCount++;
            const error = {
                success: false,
                error: {
                    code: 'DGI_SERVICE_ERROR',
                    message: 'Échec de la normalisation (erreur simulée pour test)',
                    details: `Taux de succès configuré: ${this.config.successRate}%`
                }
            };
            this.log('error', `Échec de normalisation de ${invoiceData.reference}`, error);
            throw error;
        }

        // Générer les données DGI
        const mef = this.generateMeF();
        const nim = this.generateNIM();
        const dgiCode = this.generateDGICode();
        const signature = this.generateSignature();
        
        const normalizedData = {
            invoiceId: invoiceData.id,
            mef: mef,
            nim: nim,
            dgiCode: dgiCode,
            qrCode: this.generateQRCode({ 
                mef, 
                nim, 
                reference: invoiceData.reference,
                amount: invoiceData.total,
                date: invoiceData.date
            }),
            signature: signature,
            normalizedAt: new Date().toISOString(),
            status: 'NORMALIZED',
            tenantId: invoiceData.tenantId // Préserver l'isolation tenant
        };

        this.stats.successCount++;
        
        this.log('success', `✓ Facture ${invoiceData.reference} normalisée avec succès`, {
            mef: normalizedData.mef,
            nim: normalizedData.nim,
            dgiCode: normalizedData.dgiCode
        });

        return {
            success: true,
            data: normalizedData
        };
    }

    /**
     * Vérifier une facture normalisée
     */
    async verifyInvoice(dgiCode) {
        if (!this.enabled) {
            throw new Error('Mock DGI Service non activé.');
        }

        this.stats.totalRequests++;
        
        this.log('info', `Vérification du code DGI: ${dgiCode}`);

        await this.delay(500); // Délai plus court pour la vérification

        if (!this.shouldSucceed()) {
            this.stats.errorCount++;
            throw new Error('Code DGI invalide ou facture non trouvée (erreur simulée)');
        }

        this.stats.successCount++;
        
        const verificationResult = {
            valid: true,
            dgiCode: dgiCode,
            status: 'VERIFIED',
            verifiedAt: new Date().toISOString(),
            message: 'Facture normalisée valide et authentique'
        };

        this.log('success', `✓ Code DGI ${dgiCode} vérifié avec succès`, verificationResult);

        return verificationResult;
    }

    /**
     * Obtenir les statistiques
     */
    getStats() {
        return {
            ...this.stats,
            successRate: this.stats.totalRequests > 0 
                ? ((this.stats.successCount / this.stats.totalRequests) * 100).toFixed(2) + '%'
                : '0%'
        };
    }

    /**
     * Réinitialiser les statistiques
     */
    resetStats() {
        this.stats = {
            totalRequests: 0,
            successCount: 0,
            errorCount: 0
        };
        this.log('info', 'Statistiques réinitialisées');
    }

    /**
     * Afficher le statut du service
     */
    status() {
        console.log('🛡️ Mock DGI Service Status:');
        console.log('  Statut:', this.enabled ? '✓ ACTIVÉ' : '✗ DÉSACTIVÉ');
        console.log('  Configuration:', this.config);
        console.log('  Statistiques:', this.getStats());
    }
}

// Instance globale
const mockDGI = new MockDGIService();

// Export pour utilisation dans l'application
if (typeof window !== 'undefined') {
    (window as any).MockDGI = mockDGI;
}

if (typeof module !== 'undefined' && module.exports) {
    module.exports = mockDGI;
}

// Log d'initialisation
console.log('🛡️ Mock DGI Service chargé');
console.log('💡 Utilisez window.MockDGI pour accéder au service');
console.log('📖 Appelez window.MockDGI.enable() pour activer le mode mock');

export default mockDGI;
