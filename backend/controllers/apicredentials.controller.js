const db = require('../config/database');
const { v4: uuidv4 } = require('uuid');

// List API credentials for tenant
exports.listCredentials = async (req, res, next) => {
  try {
    const tenantId = req.tenantId;

    const credentials = await db.query(
      `SELECT id, tenant_id, service_id, name, config_data, status, last_checked, created_at, updated_at 
       FROM api_credentials 
       WHERE tenant_id = ? 
       ORDER BY created_at DESC`,
      [tenantId]
    );

    // Parse JSON data and remove config_data
    const parsed = credentials.map(c => {
      const { config_data, ...rest } = c;
      return {
        ...rest,
        data: JSON.parse(config_data)
      };
    });

    res.json({
      success: true,
      data: parsed
    });
  } catch (error) {
    next(error);
  }
};

// Get single credential by ID
exports.getCredentialById = async (req, res, next) => {
  try {
    const { id } = req.params;
    const tenantId = req.tenantId;

    const credentials = await db.query(
      `SELECT id, tenant_id, service_id, name, config_data, status, last_checked, created_at, updated_at 
       FROM api_credentials 
       WHERE id = ? AND tenant_id = ?`,
      [id, tenantId]
    );

    if (credentials.length === 0) {
      return res.status(404).json({
        success: false,
        message: 'Credential not found'
      });
    }

    const { config_data, ...credentialFields } = credentials[0];
    const credential = {
      ...credentialFields,
      data: JSON.parse(config_data)
    };

    res.json({
      success: true,
      data: credential
    });
  } catch (error) {
    next(error);
  }
};

// Create new API credential
exports.createCredential = async (req, res, next) => {
  try {
    const { serviceId, name, data, status } = req.body;
    const tenantId = req.tenantId;

    // Validation
    if (!serviceId || !name || !data) {
      return res.status(400).json({
        success: false,
        message: 'serviceId, name, and data are required'
      });
    }

    const id = uuidv4();
    const configData = JSON.stringify(data);
    // Always start as PENDING - only real server validation can set CONNECTED
    const credentialStatus = 'PENDING';

    await db.query(
      `INSERT INTO api_credentials (id, tenant_id, service_id, name, config_data, status) 
       VALUES (?, ?, ?, ?, ?, ?)`,
      [id, tenantId, serviceId, name, configData, credentialStatus]
    );

    const created = await db.query(
      'SELECT * FROM api_credentials WHERE id = ?',
      [id]
    );

    const { config_data, ...credentialFields } = created[0];
    const credential = {
      ...credentialFields,
      data: JSON.parse(config_data)
    };

    res.status(201).json({
      success: true,
      data: credential
    });
  } catch (error) {
    next(error);
  }
};

// Update API credential
exports.updateCredential = async (req, res, next) => {
  try {
    const { id } = req.params;
    const { name, data, status } = req.body;
    const tenantId = req.tenantId;

    // Check if exists and belongs to tenant
    const existing = await db.query(
      'SELECT * FROM api_credentials WHERE id = ? AND tenant_id = ?',
      [id, tenantId]
    );

    if (existing.length === 0) {
      return res.status(404).json({
        success: false,
        message: 'Credential not found'
      });
    }

    // Build update query dynamically
    const updates = [];
    const values = [];

    if (name !== undefined) {
      updates.push('name = ?');
      values.push(name);
    }

    if (data !== undefined) {
      updates.push('config_data = ?');
      values.push(JSON.stringify(data));
    }

    if (status !== undefined) {
      updates.push('status = ?');
      values.push(status);
    }

    if (updates.length === 0) {
      return res.status(400).json({
        success: false,
        message: 'No fields to update'
      });
    }

    values.push(id, tenantId);

    await db.query(
      `UPDATE api_credentials SET ${updates.join(', ')} WHERE id = ? AND tenant_id = ?`,
      values
    );

    const updated = await db.query(
      'SELECT * FROM api_credentials WHERE id = ?',
      [id]
    );

    const { config_data, ...credentialFields } = updated[0];
    const credential = {
      ...credentialFields,
      data: JSON.parse(config_data)
    };

    res.json({
      success: true,
      data: credential
    });
  } catch (error) {
    next(error);
  }
};

// Delete API credential
exports.deleteCredential = async (req, res, next) => {
  try {
    const { id } = req.params;
    const tenantId = req.tenantId;

    // Check if exists
    const existing = await db.query(
      'SELECT * FROM api_credentials WHERE id = ? AND tenant_id = ?',
      [id, tenantId]
    );

    if (existing.length === 0) {
      return res.status(404).json({
        success: false,
        message: 'Credential not found'
      });
    }

    await db.query(
      'DELETE FROM api_credentials WHERE id = ? AND tenant_id = ?',
      [id, tenantId]
    );

    res.json({
      success: true,
      message: 'Credential deleted successfully'
    });
  } catch (error) {
    next(error);
  }
};

// Test API credential connection - REAL remote server validation
exports.testCredential = async (req, res, next) => {
  try {
    const { id } = req.params;
    const tenantId = req.tenantId;

    const credentials = await db.query(
      'SELECT * FROM api_credentials WHERE id = ? AND tenant_id = ?',
      [id, tenantId]
    );

    if (credentials.length === 0) {
      return res.status(404).json({
        success: false,
        message: 'Credential not found'
      });
    }

    const cred = credentials[0];
    const serviceId = cred.service_id;
    const configData = JSON.parse(cred.config_data);

    let status = 'ERROR';
    let message = 'Connection failed';
    let errorDetail = null;

    try {
      // ========================================
      // REAL connection test per service type
      // ========================================
      
      if (serviceId === 'dgi_rdc') {
        // DGI RDC: Test authentication against the DGI API
        const baseUrl = configData.baseUrl;
        const apiKey = configData.apiKey;
        const accessToken = configData.accessToken;
        const apiVersion = configData.apiVersion || 'v1';
        const timeout = (parseInt(configData.timeout) || 30) * 1000;
        
        if (!baseUrl || (!apiKey && !accessToken)) {
          throw new Error('URL de base et clé API / token requis');
        }

        const axios = require('axios');
        // Try to authenticate / ping the DGI server
        const response = await axios({
          method: 'GET',
          url: `${baseUrl}/status`,
          headers: {
            'Content-Type': 'application/json',
            ...(accessToken ? { 'Authorization': `Bearer ${accessToken}` } : {}),
            ...(apiKey ? { 'X-API-Key': apiKey } : {}),
            'X-API-Version': apiVersion
          },
          timeout: timeout,
          validateStatus: (s) => s < 500 // Accept 2xx, 3xx, 4xx to differentiate auth errors from server errors
        });

        if (response.status >= 200 && response.status < 300) {
          status = 'CONNECTED';
          message = 'Connexion au serveur DGI réussie. Authentification acceptée.';
        } else if (response.status === 401 || response.status === 403) {
          status = 'ERROR';
          message = `Authentification rejetée par le serveur DGI (HTTP ${response.status}). Vérifiez votre clé API et token.`;
        } else {
          status = 'ERROR';
          message = `Le serveur DGI a répondu avec le code ${response.status}. Authentification non validée.`;
        }

      } else if (serviceId === 'smtp') {
        // SMTP: Test real SMTP connection
        const net = require('net');
        const host = configData.host;
        const port = parseInt(configData.port) || 587;
        
        if (!host) throw new Error('SMTP host is required');

        await new Promise((resolve, reject) => {
          const socket = net.createConnection({ host, port, timeout: 10000 }, () => {
            socket.end();
            resolve(true);
          });
          socket.on('error', (err) => reject(err));
          socket.on('timeout', () => {
            socket.destroy();
            reject(new Error('Connection timeout'));
          });
        });
        
        status = 'CONNECTED';
        message = `SMTP server ${host}:${port} is reachable and responding.`;

      } else if (serviceId === 'openai') {
        // OpenAI: Verify API key by calling /v1/models
        const axios = require('axios');
        const response = await axios({
          method: 'GET',
          url: 'https://api.openai.com/v1/models',
          headers: {
            'Authorization': `Bearer ${configData.apiKey}`,
            'Content-Type': 'application/json'
          },
          timeout: 15000,
          validateStatus: (s) => s < 500
        });

        if (response.status === 200) {
          status = 'CONNECTED';
          message = 'OpenAI API key is valid. Connection authenticated.';
        } else if (response.status === 401) {
          status = 'ERROR';
          message = 'OpenAI API key is invalid or expired. Authentication rejected by server.';
        } else {
          status = 'ERROR';
          message = `OpenAI responded with HTTP ${response.status}. Authentication not confirmed.`;
        }

      } else if (serviceId === 'stripe') {
        // Stripe: Verify keys by calling /v1/balance
        const axios = require('axios');
        const response = await axios({
          method: 'GET',
          url: 'https://api.stripe.com/v1/balance',
          headers: {
            'Authorization': `Bearer ${configData.secretKey}`
          },
          timeout: 15000,
          validateStatus: (s) => s < 500
        });

        if (response.status === 200) {
          status = 'CONNECTED';
          message = 'Stripe API keys are valid. Connection authenticated.';
        } else if (response.status === 401) {
          status = 'ERROR';
          message = 'Stripe secret key is invalid. Authentication rejected by Stripe.';
        } else {
          status = 'ERROR';
          message = `Stripe responded with HTTP ${response.status}. Authentication not confirmed.`;
        }

      } else if (serviceId === 'aws_s3') {
        // AWS S3: Try a lightweight STS GetCallerIdentity-style check or HEAD on a bucket
        const axios = require('axios');
        const region = configData.region || 'us-east-1';
        // Use STS to validate credentials
        const response = await axios({
          method: 'GET',
          url: `https://sts.${region}.amazonaws.com/?Action=GetCallerIdentity&Version=2011-06-15`,
          headers: {
            'Content-Type': 'application/json'
          },
          timeout: 15000,
          validateStatus: (s) => true
        });

        // AWS STS without proper signing will return 403
        // If we get any response, the endpoint is reachable at least
        status = 'ERROR';
        message = 'AWS credentials could not be verified. Ensure Access Key ID and Secret Key are correct.';

      } else if (serviceId === 'custom_http') {
        // Generic HTTP: Test connectivity to the baseUrl
        const axios = require('axios');
        const baseUrl = configData.baseUrl;
        const authHeader = configData.authHeader;
        
        if (!baseUrl) throw new Error('Base URL is required');

        const response = await axios({
          method: 'GET',
          url: baseUrl,
          headers: {
            ...(authHeader ? { 'Authorization': authHeader } : {})
          },
          timeout: 15000,
          validateStatus: (s) => s < 500
        });

        if (response.status >= 200 && response.status < 300) {
          status = 'CONNECTED';
          message = `Server responded successfully (HTTP ${response.status}). Authentication accepted.`;
        } else if (response.status === 401 || response.status === 403) {
          status = 'ERROR';
          message = `Server rejected authentication (HTTP ${response.status}). Check your authorization header.`;
        } else {
          status = 'ERROR';
          message = `Server responded with HTTP ${response.status}. Connection not validated.`;
        }

      } else if (serviceId === 'google_sheets') {
        // Google Sheets: We can't easily test a service account without OAuth flow
        status = 'ERROR';
        message = 'Google Sheets credentials require OAuth validation. Cannot auto-verify.';

      } else {
        // Unknown service type
        status = 'ERROR';
        message = `No connection test available for service "${serviceId}". Cannot verify authentication.`;
      }

    } catch (connError) {
      status = 'ERROR';
      
      if (connError.code === 'ECONNREFUSED') {
        message = 'Connection refused. The remote server is not accepting connections.';
      } else if (connError.code === 'ENOTFOUND' || connError.code === 'EAI_AGAIN') {
        message = 'Server not found. Check the URL/hostname.';
      } else if (connError.code === 'ECONNABORTED' || connError.message?.includes('timeout')) {
        message = 'Connection timed out. The remote server did not respond in time.';
      } else if (connError.code === 'ECONNRESET') {
        message = 'Connection was reset by the remote server.';
      } else if (connError.response?.status === 401 || connError.response?.status === 403) {
        message = `Authentication rejected by remote server (HTTP ${connError.response.status}). Credentials are invalid.`;
      } else {
        message = connError.message || 'Connection failed. The remote server could not validate the credentials.';
      }
      
      errorDetail = connError.message;
      console.error(`[API Credentials Test] ${serviceId} connection error:`, connError.message);
    }

    // Update status and last_checked based on REAL test result
    await db.query(
      'UPDATE api_credentials SET status = ?, last_checked = NOW() WHERE id = ?',
      [status, id]
    );

    res.json({
      success: true,
      status: status,
      message: message,
      ...(errorDetail ? { error: errorDetail } : {})
    });
  } catch (error) {
    next(error);
  }
};
