/**
 * JMeter .jmx export service - complete port from Java HarToJmxService
 * Generates ready-to-import JMeter test plans with thread groups, samplers, and extractors
 */

class JMeterExportService {
    /** Convert HAR analysis to JMeter .jmx XML format */
    toJmx(rewrittenRequests, variables, regexByVariable) {
        const jmx = [];
        this._line(jmx, '<?xml version="1.0" encoding="UTF-8"?>');
        this._line(jmx, '<jmeterTestPlan version="1.2" properties="5.0" jmeter="5.6.3">');
        this._line(jmx, '  <hashTree>');
        this._line(jmx, '    <TestPlan guiclass="TestPlanGui" testclass="TestPlan" testname="HAR Converted Plan" enabled="true">');
        this._line(jmx, '      <stringProp name="TestPlan.comments"></stringProp>');
        this._line(jmx, '      <boolProp name="TestPlan.functional_mode">false</boolProp>');
        this._line(jmx, '      <boolProp name="TestPlan.tearDown_on_shutdown">true</boolProp>');
        this._line(jmx, '      <boolProp name="TestPlan.serialize_threadgroups">false</boolProp>');
        this._line(jmx, '      <elementProp name="TestPlan.user_defined_variables" elementType="Arguments" guiclass="ArgumentsPanel" testclass="Arguments" testname="User Variables" enabled="true">');
        this._line(jmx, '        <collectionProp name="Arguments.arguments">');
        this._appendUserVariables(jmx, variables || {});
        this._line(jmx, '        </collectionProp>');
        this._line(jmx, '      </elementProp>');
        this._line(jmx, '      <stringProp name="TestPlan.user_define_classpath"></stringProp>');
        this._line(jmx, '    </TestPlan>');
        this._line(jmx, '    <hashTree>');
        this._appendThreadGroups(jmx, rewrittenRequests || [], regexByVariable || {});
        this._line(jmx, '    </hashTree>');
        this._line(jmx, '  </hashTree>');
        this._line(jmx, '</jmeterTestPlan>');
        return jmx.join('\n');
    }

    /** Append user-defined variables section */
    _appendUserVariables(jmx, variables) {
        for (const [name, value] of Object.entries(variables)) {
            if (!name || name.trim() === '') continue;
            this._line(jmx, '          <elementProp name="%s" elementType="Argument">', this._xml(name));
            this._line(jmx, '            <stringProp name="Argument.name">%s</stringProp>', this._xml(name));
            this._line(jmx, '            <stringProp name="Argument.value">%s</stringProp>', this._xml(value || ''));
            this._line(jmx, '            <stringProp name="Argument.metadata">=</stringProp>');
            this._line(jmx, '          </elementProp>');
        }
    }

    /** Group requests by timing (>1 second gap = new transaction) */
    _groupRequestsByContainer(requests) {
        if (!requests || requests.length === 0) return [];
        
        const groups = [];
        let current = [];
        let previousTs = Number.MIN_SAFE_INTEGER;

        for (const request of requests) {
            const ts = this._parseTimestamp(request.startedDateTime);
            let startNew = current.length === 0;
            
            if (!startNew) {
                if (ts === Number.MIN_SAFE_INTEGER || previousTs === Number.MIN_SAFE_INTEGER) {
                    startNew = true;
                } else {
                    startNew = (ts - previousTs) >= 1000; // 1 second gap
                }
            }

            if (startNew) {
                if (current.length > 0) {
                    groups.push(current);
                }
                current = [];
            }

            current.push(request);
            previousTs = ts;
        }

        if (current.length > 0) {
            groups.push(current);
        }
        
        return groups;
    }

    /** Append thread groups (one per transaction) */
    _appendThreadGroups(jmx, requests, regexByVariable) {
        const containers = this._groupRequestsByContainer(requests);
        for (let i = 0; i < containers.length; i++) {
            const container = containers[i];
            if (container.length === 0) continue;
            this._appendThreadGroup(jmx, container, i + 1, regexByVariable);
        }
    }

    /** Append single thread group */
    _appendThreadGroup(jmx, requests, groupIndex, regexByVariable) {
        const threadGroupName = this._transactionTitleFor(requests[0], groupIndex);
        this._line(jmx, '      <ThreadGroup guiclass="ThreadGroupGui" testclass="ThreadGroup" testname="%s" enabled="true">', this._xml(threadGroupName));
        this._line(jmx, '        <stringProp name="ThreadGroup.on_sample_error">continue</stringProp>');
        this._line(jmx, '        <elementProp name="ThreadGroup.main_controller" elementType="LoopController" guiclass="LoopControlPanel" testclass="LoopController" testname="Loop Controller" enabled="true">');
        this._line(jmx, '          <boolProp name="LoopController.continue_forever">false</boolProp>');
        this._line(jmx, '          <stringProp name="LoopController.loops">1</stringProp>');
        this._line(jmx, '        </elementProp>');
        this._line(jmx, '        <stringProp name="ThreadGroup.num_threads">1</stringProp>');
        this._line(jmx, '        <stringProp name="ThreadGroup.ramp_time">1</stringProp>');
        this._line(jmx, '        <boolProp name="ThreadGroup.scheduler">false</boolProp>');
        this._line(jmx, '        <stringProp name="ThreadGroup.duration"></stringProp>');
        this._line(jmx, '        <stringProp name="ThreadGroup.delay"></stringProp>');
        this._line(jmx, '      </ThreadGroup>');
        this._line(jmx, '      <hashTree>');
        this._appendSamplers(jmx, requests, regexByVariable);
        this._line(jmx, '      </hashTree>');
    }

    /** Append HTTP samplers for each request */
    _appendSamplers(jmx, requests, regexByVariable) {
        for (const req of requests) {
            const url = this._parseUrl(req.rewrittenUrl);
            const headers = this._filteredHeaders(req.rewrittenHeaders || {});
            const method = (req.method || 'GET').toUpperCase();
            const body = req.rewrittenBody || '';
            const hasBody = body.trim() !== '';
            const formBody = hasBody && this._isFormEncoded(headers);
            const rawBody = hasBody && !formBody;

            const queryArgs = this._parsePairs(url.query);
            const bodyArgs = formBody ? this._parsePairs(body) : [];

            const testName = `R${req.index} ${method} ${this._safeName(req.name)}`;

            this._line(jmx, '        <HTTPSamplerProxy guiclass="HttpTestSampleGui" testclass="HTTPSamplerProxy" testname="%s" enabled="true">', this._xml(testName));
            this._line(jmx, '          <elementProp name="HTTPsampler.Arguments" elementType="Arguments">');
            this._line(jmx, '            <collectionProp name="Arguments.arguments">');

            if (rawBody) {
                this._appendRawBodyArgument(jmx, body);
            } else {
                for (const arg of queryArgs) {
                    this._appendHttpArgument(jmx, arg.name, arg.value);
                }
                for (const arg of bodyArgs) {
                    this._appendHttpArgument(jmx, arg.name, arg.value);
                }
            }

            this._line(jmx, '            </collectionProp>');
            this._line(jmx, '          </elementProp>');
            this._line(jmx, '          <stringProp name="HTTPSampler.domain">%s</stringProp>', this._xml(url.domain));
            this._line(jmx, '          <stringProp name="HTTPSampler.port">%s</stringProp>', this._xml(url.port));
            this._line(jmx, '          <stringProp name="HTTPSampler.protocol">%s</stringProp>', this._xml(url.protocol));
            this._line(jmx, '          <stringProp name="HTTPSampler.contentEncoding"></stringProp>');
            this._line(jmx, '          <stringProp name="HTTPSampler.path">%s</stringProp>', this._xml(rawBody ? url.pathWithQuery : url.path));
            this._line(jmx, '          <stringProp name="HTTPSampler.method">%s</stringProp>', this._xml(method));
            this._line(jmx, '          <boolProp name="HTTPSampler.follow_redirects">true</boolProp>');
            this._line(jmx, '          <boolProp name="HTTPSampler.auto_redirects">false</boolProp>');
            this._line(jmx, '          <boolProp name="HTTPSampler.use_keepalive">true</boolProp>');
            this._line(jmx, '          <boolProp name="HTTPSampler.DO_MULTIPART_POST">false</boolProp>');
            this._line(jmx, '          <stringProp name="HTTPSampler.embedded_url_re"></stringProp>');
            this._line(jmx, '          <boolProp name="HTTPSampler.postBodyRaw">%s</boolProp>', rawBody);
            this._line(jmx, '        </HTTPSamplerProxy>');
            this._line(jmx, '        <hashTree>');
            this._appendRegexExtractors(jmx, req.sourceVariables || {}, regexByVariable);
            this._appendHeaderManager(jmx, headers);
            this._line(jmx, '        </hashTree>');
        }
    }

    /** Append regex extractors for variable extraction */
    _appendRegexExtractors(jmx, sourceVariables, regexByVariable) {
        for (const variableName of Object.keys(sourceVariables)) {
            const regex = regexByVariable[variableName];
            if (!variableName || !regex || regex.trim() === '') continue;

            this._line(jmx, '          <RegexExtractor guiclass="RegexExtractorGui" testclass="RegexExtractor" testname="%s">', this._xml(variableName));
            this._line(jmx, '            <stringProp name="RegexExtractor.useHeaders">false</stringProp>');
            this._line(jmx, '            <stringProp name="RegexExtractor.refname">%s</stringProp>', this._xml(variableName));
            this._line(jmx, '            <stringProp name="RegexExtractor.regex">%s</stringProp>', this._xml(regex));
            this._line(jmx, '            <stringProp name="RegexExtractor.template">$1$</stringProp>');
            this._line(jmx, '            <stringProp name="RegexExtractor.default">NotFound</stringProp>');
            this._line(jmx, '            <stringProp name="RegexExtractor.match_number">1</stringProp>');
            this._line(jmx, '            <boolProp name="RegexExtractor.default_empty_value">false</boolProp>');
            this._line(jmx, '          </RegexExtractor>');
            this._line(jmx, '          <hashTree/>');
        }
    }

    /** Append HTTP header manager */
    _appendHeaderManager(jmx, headers) {
        this._line(jmx, '          <HeaderManager guiclass="HeaderPanel" testclass="HeaderManager" testname="HTTP Header Manager" enabled="true">');

        const headerEntries = Object.entries(headers);
        if (headerEntries.length === 0) {
            this._line(jmx, '            <collectionProp name="HeaderManager.headers"></collectionProp>');
        } else {
            this._line(jmx, '            <collectionProp name="HeaderManager.headers">');
            for (const [name, value] of headerEntries) {
                this._line(jmx, '              <elementProp name="" elementType="Header">');
                this._line(jmx, '                <stringProp name="Header.name">%s</stringProp>', this._xml(name));
                this._line(jmx, '                <stringProp name="Header.value">%s</stringProp>', this._xml(value));
                this._line(jmx, '              </elementProp>');
            }
            this._line(jmx, '            </collectionProp>');
        }

        this._line(jmx, '          </HeaderManager>');
        this._line(jmx, '          <hashTree/>');
    }

    /** Append raw body argument (for JSON/XML) */
    _appendRawBodyArgument(jmx, body) {
        this._appendArgument(jmx, '', body, false);
    }

    /** Append HTTP argument (query params or form fields) */
    _appendHttpArgument(jmx, name, value) {
        this._appendArgument(jmx, name, value, true);
    }

    /** Append generic argument element */
    _appendArgument(jmx, name, value, useEquals) {
        this._line(jmx, '              <elementProp name="%s" elementType="HTTPArgument">', this._xml(name));
        this._line(jmx, '                <boolProp name="HTTPArgument.always_encode">false</boolProp>');
        this._line(jmx, '                <stringProp name="Argument.name">%s</stringProp>', this._xml(name));
        this._line(jmx, '                <stringProp name="Argument.value">%s</stringProp>', this._xml(value));
        this._line(jmx, '                <stringProp name="Argument.metadata">=</stringProp>');
        this._line(jmx, '                <boolProp name="HTTPArgument.use_equals">%s</boolProp>', useEquals);
        this._line(jmx, '              </elementProp>');
    }

    /** Filter headers (remove content-length, host) */
    _filteredHeaders(headers) {
        const cleaned = {};
        for (const [name, value] of Object.entries(headers)) {
            if (!name || !value) continue;
            const lower = name.toLowerCase();
            if (lower === 'content-length' || lower === 'host') continue;
            cleaned[name] = value;
        }
        return cleaned;
    }

    /** Check if content type is form-encoded */
    _isFormEncoded(headers) {
        const contentType = this._findHeader(headers, 'content-type');
        if (!contentType) return false;
        return contentType.toLowerCase().includes('application/x-www-form-urlencoded');
    }

    /** Find header by name (case-insensitive) */
    _findHeader(headers, name) {
        for (const [key, value] of Object.entries(headers)) {
            if (name.toLowerCase() === key.toLowerCase()) {
                return value;
            }
        }
        return null;
    }

    /** Parse query string or form body into name-value pairs */
    _parsePairs(text) {
        if (!text || text.trim() === '') return [];
        const pairs = text.split('&');
        return pairs.map(pair => {
            const [name, value = ''] = pair.split('=', 2);
            return { name, value };
        });
    }

    /** Parse URL into components */
    _parseUrl(rawUrl) {
        const url = (rawUrl || '').trim();
        if (url === '') {
            return { protocol: 'https', domain: '', port: '', path: '/', query: '', pathWithQuery: '/' };
        }

        let protocol = 'https';
        let remainder = url;
        if (url.startsWith('http://')) {
            protocol = 'http';
            remainder = url.substring(7);
        } else if (url.startsWith('https://')) {
            protocol = 'https';
            remainder = url.substring(8);
        }

        const slashIndex = remainder.indexOf('/');
        const questionIndex = remainder.indexOf('?');
        let splitIndex;
        if (slashIndex < 0) {
            splitIndex = questionIndex;
        } else if (questionIndex < 0) {
            splitIndex = slashIndex;
        } else {
            splitIndex = Math.min(slashIndex, questionIndex);
        }
        if (splitIndex < 0) {
            splitIndex = remainder.length;
        }

        const hostPort = remainder.substring(0, splitIndex);
        let pathAndQuery = splitIndex < remainder.length ? remainder.substring(splitIndex) : '/';
        if (pathAndQuery.trim() === '' || !pathAndQuery.startsWith('/')) {
            pathAndQuery = '/' + pathAndQuery;
        }

        let domain = hostPort;
        let port = '';
        const colon = hostPort.lastIndexOf(':');
        if (colon > 0 && colon + 1 < hostPort.length) {
            const candidatePort = hostPort.substring(colon + 1);
            if (/^\d+$/.test(candidatePort)) {
                domain = hostPort.substring(0, colon);
                port = candidatePort;
            }
        }

        let path = pathAndQuery;
        let query = '';
        const hashIdx = path.indexOf('#');
        if (hashIdx >= 0) {
            path = path.substring(0, hashIdx);
        }
        const q = path.indexOf('?');
        if (q >= 0) {
            query = path.substring(q + 1);
            path = path.substring(0, q);
        }
        if (path.trim() === '') {
            path = '/';
        }
        const pathWithQuery = query === '' ? path : path + '?' + query;
        return { protocol, domain, port, path, query, pathWithQuery };
    }

    /** Parse ISO 8601 timestamp to milliseconds */
    _parseTimestamp(raw) {
        const text = (raw || '').trim();
        if (text === '') return Number.MIN_SAFE_INTEGER;
        try {
            return new Date(text).getTime();
        } catch (e) {
            return Number.MIN_SAFE_INTEGER;
        }
    }

    /** Generate transaction title */
    _transactionTitleFor(request, fallbackIndex) {
        const name = request ? request.name : '';
        return `SC01_${this._pad2(fallbackIndex)}-${this._normalizeTransactionLabel(name)}`;
    }

    /** Pad number to 2 digits */
    _pad2(value) {
        return value < 10 ? '0' + value : value.toString();
    }

    /** Normalize transaction label */
    _normalizeTransactionLabel(raw) {
        let text = (raw || '').trim();
        if (text === '' || text === '/') return 'Home';

        text = text.replace(/[_\s]+/g, '-');
        text = text.replace(/[^A-Za-z0-9-]+/g, '-');
        text = text.replace(/-+/g, '-');
        text = text.replace(/^-|-$/g, '');
        if (text === '') return 'Home';

        return text.charAt(0).toUpperCase() + text.substring(1);
    }

    /** Safe name for request */
    _safeName(name) {
        const text = (name || '').trim();
        return text === '' ? '/' : text;
    }

    /** Escape XML special characters */
    _xml(text) {
        const input = this._stripIllegalXmlChars((text || '').toString());
        return input
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&apos;');
    }

    /** Strip illegal XML characters */
    _stripIllegalXmlChars(input) {
        if (input === '') return input;
        let cleaned = '';
        for (let i = 0; i < input.length; i++) {
            const cp = input.codePointAt(i);
            const allowed =
                cp === 0x9 ||
                cp === 0xA ||
                cp === 0xD ||
                (cp >= 0x20 && cp <= 0xD7FF) ||
                (cp >= 0xE000 && cp <= 0xFFFD) ||
                (cp >= 0x10000 && cp <= 0x10FFFF);
            if (allowed) {
                cleaned += input[i];
                if (cp > 0xFFFF) i++; // skip surrogate pair
            }
        }
        return cleaned;
    }

    /** Add line to JMX with optional formatting */
    _line(jmx, template, ...args) {
        if (args.length === 0) {
            jmx.push(template);
        } else {
            let formatted = template;
            for (const arg of args) {
                formatted = formatted.replace('%s', arg);
            }
            jmx.push(formatted);
        }
    }
}

module.exports = { JMeterExportService };
