/**
 * Service to interact with the Lark Open APIs.
 */
var LarkAPI = (function() {
  
  /**
   * Fetches a tenant_access_token required for calling Lark Base APIs.
   */
  function getTenantAccessToken() {
    var url = "https://open.larksuite.com/open-apis/auth/v3/tenant_access_token/internal";
    var payload = {
      "app_id": CONFIG.LARK_APP_ID,
      "app_secret": CONFIG.LARK_APP_SECRET
    };
    var options = {
      "method": "post",
      "contentType": "application/json",
      "payload": JSON.stringify(payload),
      "muteHttpExceptions": true
    };
    try {
      var response = UrlFetchApp.fetch(url, options);
      var json = JSON.parse(response.getContentText());
      if (json.code !== 0) {
        console.error("Failed to get Lark Token: " + json.msg);
        return null;
      }
      return json.tenant_access_token;
    } catch (e) {
      console.error("Exception in getTenantAccessToken: " + e);
      return null;
    }
  }

  /**
   * Fetches a single record either by Lark's internal record_id or by searching the identifier column.
   */
  function fetchRecordByIdentifier(identifier) {
    var token = getTenantAccessToken();
    if (!token) return null;
    
    // If the input is a direct Bitable Record ID (starts with 'rec' and alphanumeric)
    if (identifier && identifier.length >= 10 && identifier.substring(0, 3) === "rec") {
      var getObjUrl = "https://open.larksuite.com/open-apis/bitable/v1/apps/" + CONFIG.LARK_BASE_TOKEN + "/tables/" + CONFIG.LARK_TABLE_ID + "/records/" + identifier;
      var options = {
        "method": "get",
        "headers": { "Authorization": "Bearer " + token },
        "muteHttpExceptions": true
      };
      try {
        var res = UrlFetchApp.fetch(getObjUrl, options);
        var json = JSON.parse(res.getContentText());
        if (json.code === 0 && json.data && json.data.record) {
          return json.data.record;
        }
      } catch (e) {
        console.error("Exception fetching by record_id: " + e);
      }
    }

    // Default search via configured Identifier exact match filter
    var rawFilter = 'CurrentValue.[' + CONFIG.LARK_IDENTIFIER_COLUMN + ']="' + identifier + '"';
    var encodedFilter = encodeURIComponent(rawFilter);
    var filterUrl = "https://open.larksuite.com/open-apis/bitable/v1/apps/" + 
                    CONFIG.LARK_BASE_TOKEN + "/tables/" + 
                    CONFIG.LARK_TABLE_ID + "/records?filter=" + encodedFilter;
    
    var opt = {
      "method": "get",
      "headers": { "Authorization": "Bearer " + token },
      "muteHttpExceptions": true
    };
    try {
      var response = UrlFetchApp.fetch(filterUrl, opt);
      var result = JSON.parse(response.getContentText());
      
      if (result.code !== 0) {
        console.error("API Error: " + result.code + ", Message: " + result.msg);
        return null;
      }
      if (result.data && result.data.items && result.data.items.length > 0) {
        return result.data.items[0]; // Returns { fields: {...}, record_id: "..." }
      }
      return null;
    } catch (e) {
      console.error("Exception in fetchRecordByIdentifier: " + e);
      return null;
    }
  }

  /**
   * Fetches all rows from the Lark Base, handling pagination automatically.
   */
  function fetchAllRecords() {
    var token = getTenantAccessToken();
    if (!token) return [];
    
    var url = "https://open.larksuite.com/open-apis/bitable/v1/apps/" + CONFIG.LARK_BASE_TOKEN + "/tables/" + CONFIG.LARK_TABLE_ID + "/records?page_size=500";
    var records = [];
    var hasMore = true;
    var pageToken = "";
    
    while(hasMore) {
      var fetchUrl = url + (pageToken ? "&page_token=" + pageToken : "");
      var options = {
        "method": "get",
        "headers": { "Authorization": "Bearer " + token },
        "muteHttpExceptions": true
      };
      
      try {
        var response = UrlFetchApp.fetch(fetchUrl, options);
        var result = JSON.parse(response.getContentText());
        
        if (result.code !== 0) {
          console.error("Lark API Fetch Error: " + result.msg);
          break;
        }
        
        if (result.data && result.data.items) {
          records = records.concat(result.data.items);
        }
        
        hasMore = result.data.has_more;
        pageToken = result.data.page_token;
      } catch (e) {
        console.error("Exception in fetchAllRecords: " + e);
        break;
      }
    }
    
    return records;
  }
  
  /**
   * Downloads an attachment either directly from a URL, or using a file_token and recordId.
   */
  function downloadAttachment(urlOrToken, recordId) {
    var token = getTenantAccessToken();
    if (!token) return null;
    
    var url = urlOrToken;
    // If it's a file_token and not a full URL, construct the API URL
    if (urlOrToken && urlOrToken.indexOf('http') !== 0) {
        if (!recordId) {
            console.error("Cannot download attachment: provided a file_token but missing recordId.");
            return null;
        }
        url = "https://open.larksuite.com/open-apis/bitable/v1/apps/" + 
              CONFIG.LARK_BASE_TOKEN + "/tables/" + 
              CONFIG.LARK_TABLE_ID + "/records/" + 
              recordId + "/file/" + urlOrToken;
    }
    
    var options = {
      "method": "get",
      "headers": { "Authorization": "Bearer " + token },
      "muteHttpExceptions": true
    };
    try {
      var response = UrlFetchApp.fetch(url, options);
      if (response.getResponseCode() === 200) {
        return response.getBlob();
      } else {
        console.error("Failed to download attachment: " + response.getContentText());
      }
    } catch (e) {
      console.error("Exception downloading attachment: " + e);
    }
    return null;
  }
  
  return {
    fetchRecordByIdentifier: fetchRecordByIdentifier,
    fetchAllRecords: fetchAllRecords,
    downloadAttachment: downloadAttachment,
    getTenantAccessToken: getTenantAccessToken // Exported for diagnostics
  };
})();
