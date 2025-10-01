// ...existing code...

public with sharing class SlackIntegrationController {
    
    @AuraEnabled
    // Removed @future so this method can be invoked directly from LWC/Aura.
    // Future methods are not callable from the client and would cause the
    // frontend to fail when awaiting the result.
    public static void sendSlackMessage(String text, String channel) {
        try {
            Http http = new Http();
            HttpRequest req = new HttpRequest();

            
            req.setEndpoint('callout:Slack23/chat.postMessage');
            req.setMethod('POST');
            req.setHeader('Content-Type', 'application/json; charset=utf-8');


           
            Map<String, Object> bodyMap = new Map<String, Object>();
            bodyMap.put('channel', channel);   
            bodyMap.put('text', text);
            String body= JSON.serialize(bodyMap);
            System.debug(body);
            req.setBody(body);

            HttpResponse res = http.send(req);

            if (res.getStatusCode() != 200) {
                System.debug('Slack error: ' + res.getBody());
                throw new AuraHandledException('Slack API call failed: ' + res.getBody());
            } else {
                System.debug('Slack success: ' + res.getBody());
            }

        } catch (Exception e) {
            throw new AuraHandledException('Error sending Slack message: ' + e.getMessage());
        }
    }
        @AuraEnabled(cacheable=false)
    public static Map<String, Object> getSlackMessages(String channel, Integer msgLimit, String cursor) {
        try {
            Http http = new Http();
            HttpRequest req = new HttpRequest();

            String endpoint = 'callout:Slack23/conversations.history?channel=' 
                              + EncodingUtil.urlEncode(channel, 'UTF-8');

            if (msgLimit != null) {
                endpoint += '&limit=' + (msgLimit + '');
            }
            if (cursor != null && cursor.trim().length() > 0) {
                endpoint += '&cursor=' + EncodingUtil.urlEncode(cursor, 'UTF-8');
            }

            req.setEndpoint(endpoint);
            req.setMethod('GET');
            
            req.setHeader('Accept', 'application/json');

            HttpResponse res = http.send(req);

            if (res.getStatusCode() != 200) {
                throw new AuraHandledException('Slack API call failed: ' + res.getBody());
            }

        
            Map<String, Object> slackResp = (Map<String, Object>) JSON.deserializeUntyped(res.getBody());

            Boolean ok = slackResp.containsKey('ok') ? (Boolean) slackResp.get('ok') : false;
            if (!ok) {
                String err = (slackResp.containsKey('error')) ? (String) slackResp.get('error') : 'unknown_error';
                throw new AuraHandledException('Slack error: ' + err);
            }

            List<Object> messages = slackResp.containsKey('messages') ? (List<Object>) slackResp.get('messages') : new List<Object>();

            String nextCursor = null;
            if (slackResp.containsKey('response_metadata')) {
                Map<String, Object> respMeta = (Map<String, Object>) slackResp.get('response_metadata');
                if (respMeta != null && respMeta.containsKey('next_cursor')) {
                    nextCursor = (String) respMeta.get('next_cursor');
                }
            }

            Boolean hasMore = slackResp.containsKey('has_more') ? (Boolean) slackResp.get('has_more') : false;

            // Include response_metadata.next_cursor so the frontend code that
            // inspects result.response_metadata?.next_cursor continues to work.
            Map<String, Object> respMetaOut = new Map<String, Object>{'next_cursor' => nextCursor};

            Map<String, Object> result = new Map<String, Object>{
                'messages' => messages,
                'has_more'  => hasMore,
                'next_cursor' => nextCursor,
                'response_metadata' => respMetaOut
            };

            return result;
        } catch (Exception e) {
            throw new AuraHandledException('Error fetching Slack messages: ' + e.getMessage());
        }
    }

//     @AuraEnabled(cacheable=false)
// public static Map<String, Object>getSlackMessages(String channel, Integer maxlimit, String cursor) {
//     try {
//         Http http = new Http();
//         HttpRequest req = new HttpRequest();

//         // Use Named Credential for Slack API
//         String endpoint = 'callout:Slack23/conversations.history?channel=' + channel + '&limit=' + maxlimit;
//         if (cursor != null && cursor != '') {
//             endpoint += '&cursor=' + EncodingUtil.urlEncode(cursor, 'UTF-8');
//         }

//         req.setEndpoint(endpoint);
//         req.setMethod('GET');
//         req.setHeader('Content-Type', 'application/json; charset=utf-8');
        

//         HttpResponse res = http.send(req);

//         if (res.getStatusCode() != 200) {
//             System.debug('Slack API Error: ' + res.getBody());
//             throw new AuraHandledException('Slack API call failed: ' + res.getBody());
//         }

//         Map<String, Object> result = (Map<String, Object>) JSON.deserializeUntyped(res.getBody());

//         // Build return map with messages, has_more, and next_cursor
//         Map<String, Object> responseMap = new Map<String, Object>();
//         responseMap.put('messages', result.get('messages'));
//         responseMap.put('has_more', result.get('has_more'));
//         if (result.containsKey('response_metadata')) {
//             Map<String, Object> metadata = (Map<String, Object>) result.get('response_metadata');
//             responseMap.put('next_cursor', metadata.get('next_cursor'));
//         } else {
//             responseMap.put('next_cursor', null);
//         }

//         return responseMap;

//     } catch (Exception e) {
//         throw new AuraHandledException('Error fetching Slack messages: ' + e.getMessage());
//     }
// }

    @AuraEnabled
    public static Map<String, Object> uploadFileToSlack(String fileName, String base64Data, String channel) {
    try {
        Http http = new Http();
        HttpRequest req = new HttpRequest();

        req.setEndpoint('callout:Slack23/files.upload'); 
        req.setMethod('POST');
      
        req.setHeader('Content-Type', 'multipart/form-data; boundary=boundary');

        // Decode incoming base64 data to raw bytes
        Blob fileBlob = EncodingUtil.base64Decode(base64Data);

        // Build multipart body using raw blobs so we send binary bytes,
        // not a base64 string (which inflates size and may hit limits).
        String boundary = 'boundary';
        String separator = '--' + boundary + '\r\n';
        String endMarker = '--' + boundary + '--\r\n';

        String fileHeader = 'Content-Disposition: form-data; name="file"; filename="' + fileName + '"\r\n'
            + 'Content-Type: application/octet-stream\r\n\r\n';

        // Apex's Blob.concat is not available in all contexts; build the
        // multipart body as a string with a base64-encoded file section.
        // This increases payload size (~33%) but avoids unsupported APIs.
        String fileBase64 = EncodingUtil.base64Encode(fileBlob);
        String body = separator + fileHeader + fileBase64 + '\r\n'
            + separator + 'Content-Disposition: form-data; name="channels"\r\n\r\n'
            + channel + '\r\n' + endMarker;

        req.setBodyAsBlob(Blob.valueOf(body));

        HttpResponse res = http.send(req);

        if (res.getStatusCode() != 200) {
            throw new AuraHandledException('File upload failed: ' + res.getBody());
        }

        // Parse Slack response and return file metadata to the caller
        Map<String, Object> slackResp = (Map<String, Object>) JSON.deserializeUntyped(res.getBody());
        Map<String, Object> result = new Map<String, Object>();
        String fileId = null;
        if (slackResp.containsKey('file')) {
            Map<String, Object> fileMap = (Map<String, Object>) slackResp.get('file');
            fileId = fileMap.containsKey('id') ? (String) fileMap.get('id') : null;
            // prefer permalink_public if available, otherwise url_private
            String url = fileMap.containsKey('permalink_public') ? (String) fileMap.get('permalink_public') : null;
            if (url == null && fileMap.containsKey('permalink')) url = (String) fileMap.get('permalink');
            if (url == null && fileMap.containsKey('url_private')) url = (String) fileMap.get('url_private');
            result.put('id', fileId);
            result.put('url', url);
            result.put('name', fileMap.containsKey('name') ? fileMap.get('name') : fileName);
        }

        // If we don't have a public permalink, request Slack to create one
        if (fileId != null && (result.get('url') == null)) {
            try {
                HttpRequest req2 = new HttpRequest();
                req2.setEndpoint('callout:Slack23/files.sharedPublicURL');
                req2.setMethod('POST');
                req2.setHeader('Content-Type', 'application/json; charset=utf-8');
                req2.setBody(JSON.serialize(new Map<String, Object>{ 'file' => fileId }));
                HttpResponse res2 = http.send(req2);
                if (res2.getStatusCode() == 200) {
                    Map<String, Object> resp2 = (Map<String, Object>) JSON.deserializeUntyped(res2.getBody());
                    if (resp2.containsKey('file')) {
                        Map<String, Object> fileMap2 = (Map<String, Object>) resp2.get('file');
                        String pub = fileMap2.containsKey('permalink_public') ? (String) fileMap2.get('permalink_public') : null;
                        if (pub != null) result.put('url', pub);
                    }
                }
            } catch (Exception ex) {
                // don't block the upload success if public permalink creation fails
                System.debug('Failed to create public permalink: ' + ex.getMessage());
            }
        }

        return result;
    } catch (Exception e) {
        throw new AuraHandledException('Error uploading file: ' + e.getMessage());
    }
}

    @AuraEnabled
    public static void sendSlackMessageWithAttachments(String text, String channel, String attachmentsJson) {
        try {
            Http http = new Http();
            HttpRequest req = new HttpRequest();

            req.setEndpoint('callout:Slack23/chat.postMessage');
            req.setMethod('POST');
            req.setHeader('Content-Type', 'application/json; charset=utf-8');

            Map<String, Object> bodyMap = new Map<String, Object>();
            bodyMap.put('channel', channel);
            bodyMap.put('text', text);

            if (attachmentsJson != null && attachmentsJson.trim().length() > 0) {
                // attachmentsJson should be a JSON array string; deserialize to include as structured attachments
                Object attachmentsObj = JSON.deserializeUntyped(attachmentsJson);
                bodyMap.put('attachments', attachmentsObj);
            }

            String body = JSON.serialize(bodyMap);
            req.setBody(body);

            HttpResponse res = http.send(req);

            if (res.getStatusCode() != 200) {
                System.debug('Slack error: ' + res.getBody());
                throw new AuraHandledException('Slack API call failed: ' + res.getBody());
            } else {
                System.debug('Slack success: ' + res.getBody());
            }

        } catch (Exception e) {
            throw new AuraHandledException('Error sending Slack message: ' + e.getMessage());
        }
    }
    @AuraEnabled
    public static void DeleteMessage(String channel, String ts){
        try {
           Http http = new Http();
            HttpRequest req = new HttpRequest();

            req.setEndpoint('callout:Slack23/chat.delete');
            req.setMethod('POST');
            req.setHeader('Content-Type', 'application/json; charset=utf-8');

            Map<String, Object> bodyMap = new Map<String, Object>();
            // pass actual variables (previously used literal strings)
            bodyMap.put('channel', channel);
            bodyMap.put('ts', ts);
            String body= JSON.serialize(bodyMap);
            System.debug(body);
            req.setBody(body);

            HttpResponse res = http.send(req);
            // Slack returns 200 even for logical errors; inspect body for ok flag.
            Map<String, Object> slackResp = (Map<String, Object>) JSON.deserializeUntyped(res.getBody());
            Boolean ok = slackResp.containsKey('ok') ? (Boolean) slackResp.get('ok') : false;
            if (!ok) {
                String err = slackResp.containsKey('error') ? (String) slackResp.get('error') : 'unknown_error';
                System.debug('Slack delete error: ' + res.getBody());
                throw new AuraHandledException('Slack API delete failed: ' + err);
            }
            System.debug('Slack delete success: ' + res.getBody());
            
        } catch (Exception e) {
            throw new AuraHandledException(e.getMessage());
        }
    }

    @AuraEnabled
    public static void EditMessage(String channel, String ts, String newText) {
        try {
            Http http = new Http();
            HttpRequest req = new HttpRequest();

            req.setEndpoint('callout:Slack23/chat.update');
            req.setMethod('POST');
            req.setHeader('Content-Type', 'application/json; charset=utf-8');

            Map<String, Object> bodyMap = new Map<String, Object>();
            bodyMap.put('channel', channel);
            bodyMap.put('ts', ts);
            bodyMap.put('text', newText);

            String body = JSON.serialize(bodyMap);
            req.setBody(body);

            HttpResponse res = http.send(req);
            Map<String, Object> slackResp = (Map<String, Object>) JSON.deserializeUntyped(res.getBody());
            Boolean ok = slackResp.containsKey('ok') ? (Boolean) slackResp.get('ok') : false;
            if (!ok) {
                String err = slackResp.containsKey('error') ? (String) slackResp.get('error') : 'unknown_error';
                throw new AuraHandledException('Slack API update failed: ' + err);
            }

        } catch (Exception e) {
            throw new AuraHandledException('Error editing Slack message: ' + e.getMessage());
        }
    }

    

}
