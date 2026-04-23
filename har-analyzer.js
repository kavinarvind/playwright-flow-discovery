/**
 * HAR Correlation Analyzer
 * Complete port of har-correlation-generator Java logic to JavaScript
 * Detects dynamic parameters, correlates with sources, and rewrites HAR files
 */

// ==================== Request Classification ====================

const EXCLUDED_HOSTS = new Set([
  'www.google.com',
  'www.googletagmanager.com',
  'www.google-analytics.com',
  'cdn.jsdelivr.net',
  'connect.facebook.net',
  'graph.facebook.net',
  'static.xx.fbcdn.net'
]);

const STATIC_EXTENSIONS = new Set([
  'js', 'css', 'png', 'jpg', 'jpeg', 'gif', 'svg', 'ico', 'woff', 'woff2', 'ttf', 'map'
]);

const EXCLUDED_DYNAMIC_PARAM_NAMES = new Set([
  'redirecturl', 'returnurl', 'targeturl', 'redirect', 'return',
  'url', 'uri', 'next', 'destination', 'callback', 'callbackurl'
]);

function isKnownThirdPartyHost(host) {
  const normalized = host.toLowerCase();
  if (EXCLUDED_HOSTS.has(normalized)) return true;
  for (const excluded of EXCLUDED_HOSTS) {
    if (normalized.endsWith('.' + excluded)) return true;
  }
  return false;
}

function isStaticByPath(url) {
  try {
    const path = new URL(url).pathname.toLowerCase();
    const lastDot = path.lastIndexOf('.');
    if (lastDot < 0 || lastDot === path.length - 1) return false;
    const ext = path.substring(lastDot + 1);
    return STATIC_EXTENSIONS.has(ext);
  } catch {
    return false;
  }
}

function isStaticContentType(contentType) {
  if (!contentType) return false;
  const lower = contentType.toLowerCase();
  return lower.startsWith('application/javascript') ||
         lower.startsWith('text/javascript') ||
         lower.startsWith('text/css') ||
         lower.startsWith('image/') ||
         lower.startsWith('font/');
}

function getHeaderValue(headers, name) {
  if (!Array.isArray(headers)) return '';
  const header = headers.find(h => h.name?.toLowerCase() === name.toLowerCase());
  return header?.value || '';
}

function isBusinessRequest(entry, allowedHostRoots) {
  const request = entry.request;
  const response = entry.response;
  const url = request.url;

  if (!url.startsWith('http://') && !url.startsWith('https://')) return false;

  try {
    const urlObj = new URL(url);
    const host = urlObj.hostname.toLowerCase();

    if (isKnownThirdPartyHost(host)) return false;

    if (allowedHostRoots.size > 0) {
      const hostRoot = getHostRoot(host);
      if (!allowedHostRoots.has(hostRoot)) return false;
    }

    if (isStaticByPath(url)) return false;

    const reqContentType = getHeaderValue(request.headers, 'content-type');
    const resContentType = getHeaderValue(response.headers, 'content-type');
    
    if (isStaticContentType(reqContentType) || isStaticContentType(resContentType)) {
      return false;
    }

    return true;
  } catch {
    return false;
  }
}

function getHostRoot(host) {
  const normalized = host.toLowerCase().trim();
  if (!normalized || normalized === 'localhost' || /^\d+\.\d+\.\d+\.\d+$/.test(normalized)) {
    return normalized;
  }
  const parts = normalized.split('.');
  if (parts.length < 2) return normalized;
  return parts[parts.length - 2] + '.' + parts[parts.length - 1];
}

function determineAllowedHostRoots(entries) {
  const hostCounts = new Map();

  for (const entry of entries) {
    const url = entry.request?.url || '';
    if (!url.startsWith('http')) continue;

    try {
      const host = new URL(url).hostname.toLowerCase();
      if (isKnownThirdPartyHost(host)) continue;
      if (isStaticByPath(url)) continue;

      const reqContentType = getHeaderValue(entry.request.headers, 'content-type');
      const resContentType = getHeaderValue(entry.response.headers, 'content-type');
      if (isStaticContentType(reqContentType) || isStaticContentType(resContentType)) continue;

      hostCounts.set(host, (hostCounts.get(host) || 0) + 1);
    } catch {}
  }

  if (hostCounts.size === 0) return new Set();

  // Find primary host
  let primaryHost = null;
  let maxCount = -1;
  for (const [host, count] of hostCounts) {
    if (count > maxCount) {
      maxCount = count;
      primaryHost = host;
    }
  }

  const roots = new Set();
  if (primaryHost) {
    roots.add(getHostRoot(primaryHost));
  }
  return roots;
}

// ==================== Source Match Finder ====================

class SourceSearchIndex {
  constructor() {
    this.snapshots = [];
    this.namedMatchCache = new Map();
    this.headerMatchCache = new Map();
    this.bodyMatchCache = new Map();
  }

  add(responseSnapshot) {
    if (!responseSnapshot) return;
    const decodedBody = this._decode(responseSnapshot.bodyText);
    this.snapshots.push({ snapshot: responseSnapshot, decodedBodyText: decodedBody });
    
    // Clear caches when new snapshot added
    this.namedMatchCache.clear();
    this.headerMatchCache.clear();
    this.bodyMatchCache.clear();
  }

  findFirstSourceMatch(parameterName, value) {
    if (!value || value.trim() === '') return null;

    const normalizedParameterName = (parameterName || '').trim();
    
    // Try named match first
    if (normalizedParameterName) {
      const cacheKey = `${normalizedParameterName}::${value}`;
      if (this.namedMatchCache.has(cacheKey)) {
        return this.namedMatchCache.get(cacheKey);
      }
      
      const namedMatch = this._findNamedBodyMatch(normalizedParameterName, value);
      this.namedMatchCache.set(cacheKey, namedMatch);
      if (namedMatch) return namedMatch;
    }

    // Try header match
    if (this.headerMatchCache.has(value)) {
      const cached = this.headerMatchCache.get(value);
      if (cached) return cached;
    } else {
      const headerMatch = this._findHeaderMatch(normalizedParameterName, value);
      this.headerMatchCache.set(value, headerMatch);
      if (headerMatch) return headerMatch;
    }

    // Try body match
    if (this.bodyMatchCache.has(value)) {
      return this.bodyMatchCache.get(value);
    }
    const bodyMatch = this._findBodyValueMatch(normalizedParameterName, value);
    this.bodyMatchCache.set(value, bodyMatch);
    return bodyMatch;
  }

  _findNamedBodyMatch(parameterName, value) {
    for (const indexed of this.snapshots) {
      const body = indexed.snapshot.bodyText;
      if (this._containsNamedOccurrence(body, parameterName, value) ||
          this._containsNamedOccurrence(indexed.decodedBodyText, parameterName, value)) {
        return {
          requestRef: indexed.snapshot.requestRef,
          extractionType: 'BODY',
          headerName: null,
          headerValue: null,
          responseBody: body,
          parameterName: parameterName
        };
      }
    }
    return null;
  }

  _findHeaderMatch(parameterName, value) {
    for (const indexed of this.snapshots) {
      for (const [headerName, headerValue] of Object.entries(indexed.snapshot.headers)) {
        if (headerValue && headerValue.includes(value)) {
          return {
            requestRef: indexed.snapshot.requestRef,
            extractionType: 'HEADER',
            headerName: headerName,
            headerValue: headerValue,
            responseBody: indexed.snapshot.bodyText,
            parameterName: parameterName
          };
        }
      }
    }
    return null;
  }

  _findBodyValueMatch(parameterName, value) {
    for (const indexed of this.snapshots) {
      const body = indexed.snapshot.bodyText;
      if ((body && body.includes(value)) ||
          (indexed.decodedBodyText !== body && indexed.decodedBodyText.includes(value))) {
        return {
          requestRef: indexed.snapshot.requestRef,
          extractionType: 'BODY',
          headerName: null,
          headerValue: null,
          responseBody: body,
          parameterName: parameterName
        };
      }
    }
    return null;
  }

  _containsNamedOccurrence(text, parameterName, value) {
    if (!text || !parameterName || !value) return false;

    // Check common patterns
    if (text.includes(`${parameterName}=${value}`) ||
        text.includes(`${parameterName}\\u003d${value}`) ||
        text.includes(`"${parameterName}":"${value}"`) ||
        text.includes(`\\"${parameterName}\\":\\"${value}\\"`)) {
      return true;
    }

    const decoded = this._decode(text);
    return decoded !== text && decoded.includes(`${parameterName}=${value}`);
  }

  _decode(value) {
    try {
      return decodeURIComponent(value);
    } catch {
      return value;
    }
  }
}

// ==================== Correlation Regex Builder ====================

class CorrelationRegexBuilder {
  buildRegexByVariable(variableToSourceMatch, variables) {
    const result = {};
    if (!variableToSourceMatch || !variables) return result;

    for (const [variableName, sourceMatch] of Object.entries(variableToSourceMatch)) {
      if (!variableName || !variableName.trim()) continue;
      const value = variables[variableName];
      const regex = this._buildExtractionRegex(sourceMatch, value);
      if (regex && regex.trim()) {
        result[variableName] = regex;
      }
    }
    return result;
  }

  _buildExtractionRegex(match, value) {
    if (!match || !value || !value.trim()) return null;

    const extractionType = match.extractionType || '';
    
    if (extractionType === 'HEADER') {
      return this._buildDelimitedRegex(match.headerValue || '', value, 16, 16);
    }

    const response = match.responseBody || '';
    const requestUrl = match.requestRef?.url || '';
    const requestBody = match.requestRef?.body || '';

    // Try URL param regex
    const urlParamRegex = this._firstNonBlank(
      this._tryBuildUrlParamRegex(requestUrl, value, match.parameterName),
      this._tryBuildUrlParamRegex(response, value, match.parameterName),
      this._tryBuildUrlParamRegex(requestBody, value, match.parameterName)
    );
    if (urlParamRegex) return urlParamRegex;

    // Try JSON field regex
    const jsonFieldRegex = this._firstNonBlank(
      this._tryBuildJsonStringFieldRegex(response, value, match.parameterName),
      this._tryBuildJsonStringFieldRegex(requestBody, value, match.parameterName),
      this._tryBuildJsonStringFieldRegex(requestUrl, value, match.parameterName)
    );
    if (jsonFieldRegex) return jsonFieldRegex;

    // Fallback: delimited regex
    const candidate = this._firstContaining(value, response, requestUrl, requestBody);
    if (!candidate || !candidate.trim()) return null;
    return this._buildDelimitedRegex(candidate, value, 16, 16);
  }

  _tryBuildUrlParamRegex(text, value, parameterName) {
    if (!text || !text.trim() || !value || !value.trim()) return null;

    const normalizedParameterName = (parameterName || '').trim();
    if (!normalizedParameterName) return null;

    const separators = ['?', '&', '\\u0026', '&amp;', '%3F', '%26'];
    const assignments = ['=', '\\u003d', '%3D'];
    const suffixes = ['&', '\\u0026', '&amp;', '#', '\\u0023', '%26', '%23'];

    for (const separator of separators) {
      for (const assignment of assignments) {
        const needle = separator + normalizedParameterName + assignment + value;
        const start = text.indexOf(needle);
        if (start < 0) continue;

        const prefix = normalizedParameterName + assignment;
        const afterIdx = start + separator.length + normalizedParameterName.length + assignment.length + value.length;
        
        let regex = this._regexEscape(prefix) + '(.+?)';
        
        if (afterIdx < text.length) {
          for (const suffix of suffixes) {
            if (text.startsWith(suffix, afterIdx)) {
              regex += this._regexEscape(suffix);
              break;
            }
          }
        }
        return regex;
      }
    }

    // Try without separator prefix
    for (const assignment of assignments) {
      const needle = normalizedParameterName + assignment + value;
      const start = text.indexOf(needle);
      if (start < 0) continue;

      const prefix = normalizedParameterName + assignment;
      const afterIdx = start + normalizedParameterName.length + assignment.length + value.length;
      
      let regex = this._regexEscape(prefix) + '(.+?)';
      
      if (afterIdx < text.length) {
        for (const suffix of suffixes) {
          if (text.startsWith(suffix, afterIdx)) {
            regex += this._regexEscape(suffix);
            break;
          }
        }
      }
      return regex;
    }

    return null;
  }

  _tryBuildJsonStringFieldRegex(text, value, parameterName) {
    if (!text || !text.trim() || !value || !value.trim()) return null;

    const expectedKey = (parameterName || '').trim();
    
    // Try exact match with expected key
    if (expectedKey) {
      const plainNeedle = `"${expectedKey}":"${value}"`;
      if (text.includes(plainNeedle)) {
        return `"${this._regexEscape(expectedKey)}"\\s*:\\s*"(.+?)"`;
      }

      const escapedNeedle = `\\"${expectedKey}\\":\"${value}\\"`;
      if (text.includes(escapedNeedle)) {
        return `\\\\"${this._regexEscape(expectedKey)}\\\\":\\\\"(.+?)\\\\"`;
      }
    }

    // Find JSON field before value
    const idx = text.indexOf(value);
    if (idx < 0) return null;

    const jsonFieldPrefix = /"([^"]{1,80})"\s*:\s*"/g;
    let match;
    while ((match = jsonFieldPrefix.exec(text)) !== null) {
      if (match.index + match[0].length === idx) {
        const key = match[1];
        if (key && key.trim() && (!expectedKey || key === expectedKey)) {
          return `"${this._regexEscape(key)}"\\s*:\\s*"(.+?)"`;
        }
      }
    }

    return null;
  }

  _buildDelimitedRegex(haystack, value, beforeLimit, afterLimit) {
    if (!haystack || !haystack.trim() || !value || !value.trim()) return null;

    const idx = haystack.indexOf(value);
    if (idx < 0) return null;

    const before = this._extractMinimalPrefix(haystack, idx, beforeLimit);
    const after = this._extractMinimalSuffix(haystack, idx + value.length, afterLimit);

    let regex = '';
    if (before) regex += this._regexEscape(before);
    regex += '(.+?)';
    if (after) regex += this._regexEscape(after);
    return regex;
  }

  _extractMinimalPrefix(text, valueStart, beforeLimit) {
    if (!text || valueStart <= 0) return '';

    const lowerBound = Math.max(0, valueStart - Math.max(0, beforeLimit));
    let start = valueStart;
    
    while (start > lowerBound) {
      const current = text.charAt(start - 1);
      if (/[a-zA-Z0-9_\-=:]/.test(current)) {
        start--;
        continue;
      }
      break;
    }
    
    return text.substring(start, valueStart);
  }

  _extractMinimalSuffix(text, valueEnd, afterLimit) {
    if (!text || valueEnd < 0 || valueEnd >= text.length) return '';

    const upperBound = Math.min(text.length, valueEnd + Math.max(0, afterLimit));
    let end = valueEnd;
    
    while (end < upperBound) {
      const current = text.charAt(end);
      if (!/[a-zA-Z0-9_\-]/.test(current)) {
        end++;
        if (current === '\\' && end < upperBound) {
          end++;
        }
        break;
      }
      break;
    }
    
    return text.substring(valueEnd, end);
  }

  _regexEscape(text) {
    if (!text) return '';
    return text.replace(/[\\.*+?^${}()|[\]]/g, '\\$&');
  }

  _firstNonBlank(...values) {
    for (const value of values) {
      if (value && value.trim()) return value;
    }
    return null;
  }

  _firstContaining(needle, ...candidates) {
    if (!needle || !needle.trim()) return '';
    for (const candidate of candidates) {
      if (candidate && candidate.trim() && candidate.includes(needle)) {
        return candidate;
      }
    }
    return '';
  }
}

// ==================== HAR Analysis Service ====================

class HarAnalysisService {
  constructor() {
    this.regexBuilder = new CorrelationRegexBuilder();
  }

  analyze(harData) {
    // Deep clone HAR data to preserve original
    const originalHar = JSON.parse(JSON.stringify(harData));
    const modifiedHar = JSON.parse(JSON.stringify(harData));
    
    const entries = originalHar.log?.entries || [];
    const modifiedEntries = modifiedHar.log?.entries || [];
    
    if (entries.length === 0) {
      throw new Error('No entries found in HAR file');
    }

    // Determine allowed hosts
    const allowedHostRoots = determineAllowedHostRoots(entries);

    // Filter business entries (keep indices aligned with original)
    const businessIndices = [];
    for (let i = 0; i < entries.length; i++) {
      if (isBusinessRequest(entries[i], allowedHostRoots)) {
        businessIndices.push(i);
      }
    }

    // Initialize tracking structures
    const variables = {};
    const valueToVariable = new Map();
    const variableToSourceMatch = {};
    const usedVariableNames = new Set();
    const sourceSearchIndex = new SourceSearchIndex();
    const pathRewriteSuggestions = [];

    // Process each business entry
    for (const idx of businessIndices) {
      const originalEntry = entries[idx];
      const modifiedEntry = modifiedEntries[idx];
      const request = modifiedEntry.request;
      const response = modifiedEntry.response;

      const requestRef = {
        index: idx + 1,
        name: this._deriveRequestName(originalEntry.request.url),
        method: originalEntry.request.method,
        url: originalEntry.request.url,
        body: originalEntry.request.postData?.text || ''
      };

      // Rewrite URL (path variables, query parameters)
      this._rewriteUrl(request, valueToVariable, variableToSourceMatch, variables, usedVariableNames, sourceSearchIndex, pathRewriteSuggestions, requestRef);

      // Rewrite body
      this._rewriteBody(request, valueToVariable, variableToSourceMatch, variables, usedVariableNames, sourceSearchIndex);

      // Add response to source index for future correlation
      const responseSnapshot = this._createResponseSnapshot(response, requestRef);
      sourceSearchIndex.add(responseSnapshot);
    }

    // Filter modified HAR to only business entries
    modifiedHar.log.entries = modifiedEntries.filter((_, i) => businessIndices.includes(i));

    // Build regex patterns
    const regexByVariable = this.regexBuilder.buildRegexByVariable(variableToSourceMatch, variables);

    // Build correlation table
    const correlations = this._buildCorrelationTable(variableToSourceMatch, variables, regexByVariable);

    // Build rewritten requests table
    const rewrittenRequests = this._buildRewrittenRequests(
      entries,
      modifiedEntries,
      businessIndices,
      variableToSourceMatch,
      variables
    );

    return {
      totalEntries: entries.length,
      businessEntries: businessIndices.length,
      variableCount: Object.keys(variables).length,
      variables: variables,
      regexByVariable: regexByVariable,
      correlations: correlations,
      rewrittenRequests: rewrittenRequests,
      pathRewriteSuggestions: pathRewriteSuggestions,
      modifiedHarJson: JSON.stringify(modifiedHar, null, 2),
      variablesJson: variables,  // Use object directly, not stringified
      summary: {
        hostsAnalyzed: Array.from(allowedHostRoots),
        staticFilesFiltered: entries.length - businessIndices.length
      }
    };
  }

  _rewriteUrl(request, valueToVariable, variableToSourceMatch, variables, usedVariableNames, sourceSearchIndex, pathRewriteSuggestions, requestRef) {
    try {
      const urlObj = new URL(request.url);
      
      // Rewrite path variables
      const pathSegments = urlObj.pathname.split('/');
      for (let i = 0; i < pathSegments.length; i++) {
        const segment = pathSegments[i];
        if (!segment || segment.includes('${')) continue;
        
        const decoded = decodeURIComponent(segment);
        if (this._looksLikePathVariableCandidate(decoded)) {
          const variableName = this._resolveVariableName(
            this._derivePathVariableHint(i > 0 ? pathSegments[i-1] : '', decoded),
            decoded,
            valueToVariable,
            variableToSourceMatch,
            variables,
            usedVariableNames,
            sourceSearchIndex
          );
          
          if (variableName) {
            pathSegments[i] = '${' + variableName + '}';
          }
        }
      }
      urlObj.pathname = pathSegments.join('/');

      // Rewrite query parameters
      const newSearchParams = new URLSearchParams();
      for (const [name, value] of urlObj.searchParams) {
        if (!value || this._shouldExcludeFromVariableization(name, value)) {
          newSearchParams.append(name, value);
          continue;
        }

        const variableName = this._resolveVariableName(
          name,
          value,
          valueToVariable,
          variableToSourceMatch,
          variables,
          usedVariableNames,
          sourceSearchIndex
        );

        newSearchParams.append(name, variableName ? '${' + variableName + '}' : value);
      }
      
      urlObj.search = newSearchParams.toString();
      request.url = urlObj.toString();

      // Also update queryString array
      if (Array.isArray(request.queryString)) {
        request.queryString = Array.from(urlObj.searchParams).map(([name, value]) => ({
          name,
          value
        }));
      }
    } catch (e) {
      console.error('Error rewriting URL:', e);
    }
  }

  _rewriteBody(request, valueToVariable, variableToSourceMatch, variables, usedVariableNames, sourceSearchIndex) {
    if (!request.postData) return;

    const mimeType = request.postData.mimeType || '';
    let text = request.postData.text || '';

    // JSON body
    if (text && (mimeType.includes('json') || text.trim().startsWith('{'))) {
      try {
        const json = JSON.parse(text);
        this._rewriteJsonObject(json, valueToVariable, variableToSourceMatch, variables, usedVariableNames, sourceSearchIndex);
        request.postData.text = JSON.stringify(json);
        return;
      } catch {}
    }

    // Form-encoded body
    if (text && text.includes('=')) {
      const pairs = text.split('&');
      const rewrittenPairs = [];

      for (const pair of pairs) {
        const [name, value] = pair.split('=', 2);
        if (!value || value.trim() === '') {
          rewrittenPairs.push(pair);
          continue;
        }

        try {
          const decodedValue = decodeURIComponent(value);
          if (this._shouldExcludeFromVariableization(name, decodedValue)) {
            rewrittenPairs.push(pair);
            continue;
          }

          const variableName = this._resolveVariableName(
            decodeURIComponent(name),
            decodedValue,
            valueToVariable,
            variableToSourceMatch,
            variables,
            usedVariableNames,
            sourceSearchIndex
          );

          if (variableName) {
            rewrittenPairs.push(`${name}=\${${variableName}}`);
          } else {
            rewrittenPairs.push(pair);
          }
        } catch {
          rewrittenPairs.push(pair);
        }
      }

      request.postData.text = rewrittenPairs.join('&');
    }

    // Update params array if present
    if (Array.isArray(request.postData.params)) {
      request.postData.params = request.postData.params.map(param => {
        const value = param.value;
        if (!value || this._shouldExcludeFromVariableization(param.name, value)) {
          return param;
        }

        const variableName = this._resolveVariableName(
          param.name,
          value,
          valueToVariable,
          variableToSourceMatch,
          variables,
          usedVariableNames,
          sourceSearchIndex
        );

        return {
          ...param,
          value: variableName ? '${' + variableName + '}' : value
        };
      });
    }
  }

  _rewriteJsonObject(obj, valueToVariable, variableToSourceMatch, variables, usedVariableNames, sourceSearchIndex) {
    if (typeof obj !== 'object' || obj === null) return;

    if (Array.isArray(obj)) {
      for (let i = 0; i < obj.length; i++) {
        if (typeof obj[i] === 'string') {
          const variableName = this._resolveVariableName(
            '',
            obj[i],
            valueToVariable,
            variableToSourceMatch,
            variables,
            usedVariableNames,
            sourceSearchIndex
          );
          if (variableName) {
            obj[i] = '${' + variableName + '}';
          }
        } else if (typeof obj[i] === 'object') {
          this._rewriteJsonObject(obj[i], valueToVariable, variableToSourceMatch, variables, usedVariableNames, sourceSearchIndex);
        }
      }
    } else {
      for (const [key, value] of Object.entries(obj)) {
        if (typeof value === 'string' && value.trim()) {
          const variableName = this._resolveVariableName(
            key,
            value,
            valueToVariable,
            variableToSourceMatch,
            variables,
            usedVariableNames,
            sourceSearchIndex
          );
          if (variableName) {
            obj[key] = '${' + variableName + '}';
          }
        } else if (typeof value === 'object' && value !== null) {
          this._rewriteJsonObject(value, valueToVariable, variableToSourceMatch, variables, usedVariableNames, sourceSearchIndex);
        }
      }
    }
  }

  _resolveVariableName(parameterName, value, valueToVariable, variableToSourceMatch, variables, usedVariableNames, sourceSearchIndex) {
    if (!value || value.trim() === '') return null;
    if (value.startsWith('${') && value.endsWith('}')) return null;
    if (this._shouldExcludeFromVariableization(parameterName, value)) return null;

    // Check if we already have a variable for this value
    let variableName = valueToVariable.get(value);
    
    if (!variableName) {
      // Search for source of this value
      const sourceMatch = sourceSearchIndex.findFirstSourceMatch(parameterName, value);
      
      if (sourceMatch) {
        // Create new variable
        variableName = this._uniqueVariableName(parameterName, usedVariableNames);
        usedVariableNames.add(variableName);
        valueToVariable.set(value, variableName);
        variableToSourceMatch[variableName] = sourceMatch;
        variables[variableName] = value;
      }
    }

    return variableName;
  }

  _looksLikePathVariableCandidate(value) {
    const text = (value || '').trim();
    if (!text || text.includes('${')) return false;
    
    // Must have digits or special chars (looks like an ID)
    return /[\d\-_]/.test(text) && !/^[a-z]+$/i.test(text);
  }

  _derivePathVariableHint(previousSegment, currentSegment) {
    const normalized = this._normalizeParameterName(previousSegment);
    if (normalized) {
      if (normalized.endsWith('ies') && normalized.length > 3) {
        return normalized.substring(0, normalized.length - 3) + 'yid';
      }
      if (normalized.endsWith('s') && normalized.length > 1) {
        return normalized.substring(0, normalized.length - 1) + 'id';
      }
      return normalized + 'id';
    }
    return 'pathid';
  }

  _buildRewrittenRequests(originalEntries, modifiedEntries, businessIndices, variableToSourceMatch, variables) {
    const requests = [];

    for (const idx of businessIndices) {
      const originalEntry = originalEntries[idx];
      const modifiedEntry = modifiedEntries[idx];
      
      const originalUrl = originalEntry.request.url;
      const modifiedUrl = modifiedEntry.request.url;
      const hasChanges = originalUrl !== modifiedUrl || 
                        (originalEntry.request.postData?.text !== modifiedEntry.request.postData?.text);

      if (hasChanges) {
        // Find variables used in this request
        const usedVariables = {};
        for (const [varName, value] of Object.entries(variables)) {
          if (modifiedUrl.includes('${' + varName + '}') || 
              (modifiedEntry.request.postData?.text || '').includes('${' + varName + '}')) {
            usedVariables[varName] = value;
            
            // Add source info
            const sourceMatch = variableToSourceMatch[varName];
            if (sourceMatch) {
              requests.push({
                index: idx + 1,
                kind: 'MODIFIED',
                name: this._deriveRequestName(originalUrl),
                method: originalEntry.request.method,
                startedDateTime: originalEntry.startedDateTime,
                originalUrl,
                rewrittenUrl: modifiedUrl,
                originalBody: originalEntry.request.postData?.text || '',
                rewrittenBody: modifiedEntry.request.postData?.text || '',
                variables: usedVariables,
                sourceRequestIndex: sourceMatch.requestRef.index,
                sourceRequestName: sourceMatch.requestRef.name,
                sourceExtractionType: sourceMatch.extractionType
              });
              break; // Only add once per request
            }
          }
        }
      }
    }

    requests.sort((a, b) => a.index - b.index);
    return requests;
  }

  _extractParameters(request) {
    const params = [];

    // Extract query parameters
    try {
      const url = new URL(request.url);
      for (const [name, value] of url.searchParams) {
        if (value && value.trim()) {
          params.push({ name, value, source: 'query' });
        }
      }
    } catch {}

    // Extract POST body parameters
    if (request.postData) {
      const mimeType = request.postData.mimeType || '';
      const text = request.postData.text || '';

      // Form data
      if (request.postData.params && Array.isArray(request.postData.params)) {
        for (const param of request.postData.params) {
          if (param.value && param.value.trim()) {
            params.push({ name: param.name || 'body_param', value: param.value, source: 'form' });
          }
        }
      }

      // JSON body
      if (text && (mimeType.includes('json') || text.trim().startsWith('{'))) {
        try {
          const json = JSON.parse(text);
          this._extractJsonParams(json, '', params);
        } catch {}
      }

      // URL-encoded body
      if (text && text.includes('=') && !mimeType.includes('json')) {
        const pairs = text.split('&');
        for (const pair of pairs) {
          const [name, value] = pair.split('=', 2);
          if (value && value.trim()) {
            try {
              const decodedValue = decodeURIComponent(value);
              params.push({ name: decodeURIComponent(name || 'body_param'), value: decodedValue, source: 'body' });
            } catch {
              params.push({ name: name || 'body_param', value: value, source: 'body' });
            }
          }
        }
      }
    }

    return params;
  }

  _extractJsonParams(obj, prefix, params) {
    if (typeof obj !== 'object' || obj === null) return;

    if (Array.isArray(obj)) {
      obj.forEach((item, idx) => this._extractJsonParams(item, `${prefix}[${idx}]`, params));
    } else {
      for (const [key, value] of Object.entries(obj)) {
        const fullKey = prefix ? `${prefix}.${key}` : key;
        if (typeof value === 'string' && value.trim()) {
          params.push({ name: key, value: value, source: 'json' });
        } else if (typeof value === 'object' && value !== null) {
          this._extractJsonParams(value, fullKey, params);
        }
      }
    }
  }

  _createResponseSnapshot(response, requestRef) {
    const bodyText = response.content?.text || '';
    const headers = {};
    
    if (Array.isArray(response.headers)) {
      for (const header of response.headers) {
        if (header.value && header.value.trim()) {
          headers[header.name] = header.value;
        }
      }
    }

    return { bodyText, headers, requestRef };
  }

  _shouldExcludeFromVariableization(parameterName, value) {
    // Exclude redirect URLs
    const normalized = this._normalizeParameterName(parameterName);
    if (normalized && EXCLUDED_DYNAMIC_PARAM_NAMES.has(normalized)) {
      return true;
    }

    // Exclude URL-like values
    if (this._looksLikeUrlOrPath(value)) {
      return true;
    }

    return false;
  }

  _looksLikeUrlOrPath(value) {
    const trimmed = (value || '').trim();
    if (!trimmed) return false;

    const lower = trimmed.toLowerCase();
    
    // URL protocols
    if (lower.startsWith('http://') || lower.startsWith('https://') || lower.startsWith('//')) {
      return true;
    }

    // Path-like
    if (trimmed.startsWith('/') || trimmed.startsWith('./') || trimmed.startsWith('../')) {
      return true;
    }

    // Contains path separators without spaces (likely a path)
    if (trimmed.includes('/') && !trimmed.includes(' ')) {
      return true;
    }

    return false;
  }

  _normalizeParameterName(parameterName) {
    return (parameterName || '').toLowerCase().replace(/[^a-z0-9]/g, '');
  }

  _uniqueVariableName(sourceName, usedNames) {
    const base = this._toSafeVariableName(sourceName);
    let candidate = base;
    let i = 2;
    
    while (usedNames.has(candidate)) {
      candidate = `${base}_${i}`;
      i++;
    }
    
    return candidate;
  }

  _toSafeVariableName(raw) {
    let normalized = (raw || 'var').trim().toLowerCase();
    if (!normalized) normalized = 'var';
    
    // Replace non-alphanumeric with underscore
    normalized = normalized.replace(/[^a-z0-9_]/g, '_');
    
    // Collapse multiple underscores
    normalized = normalized.replace(/_+/g, '_');
    
    // Remove leading underscore
    if (normalized.startsWith('_')) {
      normalized = normalized.substring(1);
    }
    
    if (!normalized) normalized = 'var';
    
    // Ensure doesn't start with digit
    if (/^\d/.test(normalized)) {
      normalized = 'var_' + normalized;
    }
    
    return normalized;
  }

  _deriveRequestName(url) {
    try {
      const urlObj = new URL(url);
      const path = urlObj.pathname;
      if (!path || path === '/') return '/';

      const segments = path.split('/').filter(s => s.trim());
      if (segments.length === 0) return '/';

      // Return last segment with ASCII letters, or just last segment
      for (let i = segments.length - 1; i >= 0; i--) {
        const segment = decodeURIComponent(segments[i]).trim();
        if (/[a-zA-Z]/.test(segment)) {
          return segment;
        }
      }

      return segments[segments.length - 1];
    } catch {
      return '/';
    }
  }

  _buildCorrelationTable(variableToSourceMatch, variables, regexByVariable) {
    const correlations = [];

    for (const [variableName, sourceMatch] of Object.entries(variableToSourceMatch)) {
      const value = variables[variableName];
      const regex = regexByVariable[variableName] || '';
      const sourceRequest = sourceMatch.requestRef;

      correlations.push({
        variable: variableName,
        value: value,
        valuePreview: value.length > 50 ? value.substring(0, 47) + '...' : value,
        extractionType: sourceMatch.extractionType,
        sourceRequestIndex: sourceRequest.index,
        sourceRequestName: sourceRequest.name,
        sourceRequestMethod: sourceRequest.method,
        sourceRequestUrl: sourceRequest.url,
        parameterName: sourceMatch.parameterName || '',
        headerName: sourceMatch.headerName || '',
        regex: regex,
        regexPreview: regex.length > 80 ? regex.substring(0, 77) + '...' : regex
      });
    }

    // Sort by source request index
    correlations.sort((a, b) => a.sourceRequestIndex - b.sourceRequestIndex);

    return correlations;
  }
}

module.exports = { HarAnalysisService };
