// public with sharing class SlackIntegrationController { // @AuraEnabled // public static void sendSlackMessage(String text, String channel) { // try { // // Slack Webhook URL (set up in Custom Metadata or Custom Setting ideally) // String slackWebhookUrl = '<REDACTED_SLACK_WEBHOOK>'; // // Build the request body // Map<String, Object> payload = new Map<String, Object>(); // // payload.put('channel', channel); // payload.put('text', text); // String body = JSON.serialize(payload); // // Prepare HTTP request // Http http = new Http(); // HttpRequest request = new HttpRequest(); // request.setEndpoint(slackWebhookUrl); // request.setMethod('POST'); // request.setHeader('Content-Type', 'application/json'); // request.setBody(body); // // Send request // HttpResponse response = http.send(request); // if (response.getStatusCode() != 200) { // throw new AuraHandledException('Slack API call failed: ' + response.getBody()); // } // } catch (Exception e) { // throw new AuraHandledException('Error sending message: ' + e.getMessage()); // } // } // }

public with sharing class SlackIntegrationController {
    
    @AuraEnabled
    @future(callout=true)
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
        @AuraEnabled(cacheable=true)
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

            Map<String, Object> result = new Map<String, Object>{
                'messages' => messages,
                'has_more'  => hasMore,
                'next_cursor' => nextCursor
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
public static void uploadFileToSlack(String fileName, String base64Data, String channel) {
    try {
        Http http = new Http();
        HttpRequest req = new HttpRequest();

        req.setEndpoint('callout:Slack23/files.upload'); 
        req.setMethod('POST');
      
        req.setHeader('Content-Type', 'multipart/form-data; boundary=boundary');

        Blob fileBlob = EncodingUtil.base64Decode(base64Data);
        String body = '--boundary\r\n'
            + 'Content-Disposition: form-data; name="file"; filename="' + fileName + '"\r\n'
            + 'Content-Type: application/octet-stream\r\n\r\n'
            + EncodingUtil.base64Encode(fileBlob) + '\r\n'
            + '--boundary\r\n'
            + 'Content-Disposition: form-data; name="channels"\r\n\r\n'
            + channel + '\r\n'
            + '--boundary--';

        req.setBodyAsBlob(Blob.valueOf(body));

        HttpResponse res = http.send(req);

        if (res.getStatusCode() != 200) {
            throw new AuraHandledException('File upload failed: ' + res.getBody());
        }
    } catch (Exception e) {
        throw new AuraHandledException('Error uploading file: ' + e.getMessage());
    }
}

    

}
