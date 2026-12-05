// Logger Configuration

const fs = require('fs');
const path = require('path');

class Logger {
    constructor() {
        this.logDir = path.join(__dirname, '../logs');
        if (!fs.existsSync(this.logDir)) {
            fs.mkdirSync(this.logDir, { recursive: true });
        }
    }

    getTimestamp() {
        return new Date().toISOString();
    }

    formatLog(level, message, data = {}) {
        return JSON.stringify({
            timestamp: this.getTimestamp(),
            level,
            message,
            ...data
        });
    }

    writeLog(filename, content) {
        const filepath = path.join(this.logDir, filename);
        fs.appendFileSync(filepath, content + '\n');
    }

    info(message, data) {
        const log = this.formatLog('INFO', message, data);
        console.log(log);
        this.writeLog('app.log', log);
    }

    error(message, data) {
        const log = this.formatLog('ERROR', message, data);
        console.error(log);
        this.writeLog('error.log', log);
    }

    warn(message, data) {
        const log = this.formatLog('WARN', message, data);
        console.warn(log);
        this.writeLog('app.log', log);
    }

    debug(message, data) {
        const log = this.formatLog('DEBUG', message, data);
        if (process.env.NODE_ENV === 'development') {
            console.log(log);
        }
        this.writeLog('debug.log', log);
    }
}

module.exports = new Logger();
