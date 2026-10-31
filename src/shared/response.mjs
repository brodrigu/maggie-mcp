// CORS headers for all responses
const corsHeaders = {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS, PUT, DELETE, PATCH',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization',
    'Access-Control-Max-Age': '86400'
};

export const sendResponse = (statusCode, body) => {
    return {
        statusCode,
        headers: {
            'cache-control': 'no-cache, no-store, must-revalidate, max-age=0, s-maxage=0',
            ...corsHeaders
        },
        body
    };
};

export const sendJSONResponse = (statusCode, body) => {
    return {
        statusCode,
        headers: {
            'cache-control': 'no-cache, no-store, must-revalidate, max-age=0, s-maxage=0',
            'content-type': 'application/json',
            ...corsHeaders
        },
        body: JSON.stringify(body)
    };
};

export const sendRPCResponse = (id, result, error = null) => {
    const response = {
        jsonrpc: "2.0",
        id
    };
    
    if (error) {
        response.error = error;
    } else {
        response.result = result;
    }
    
    return {
        statusCode: 200,
        headers: {
            'cache-control': 'no-cache, no-store, must-revalidate, max-age=0, s-maxage=0',
            'content-type': 'application/json',
            ...corsHeaders
        },
        body: JSON.stringify(response)
    };
};

export const sendOptionsResponse = () => {
    return {
        statusCode: 204,
        headers: {
            ...corsHeaders
        },
        body: ''
    };
};
