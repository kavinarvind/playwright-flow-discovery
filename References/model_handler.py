import json
import logging
import streamlit as st
import boto3

logger = logging.getLogger()
logger.setLevel(logging.INFO)

# Map your CLI profile‐names to their AWS Account IDs
PROFILE_ACCOUNT_IDS = {
    "nft":   "940881760319",
    "kavin": "998151529526",
}

# ARN templates for non–Nova Pro models
ARN_TEMPLATES = {
    "Claude - 3.5 Sonnet v2":
        "arn:aws:bedrock:us-east-1:{account}:inference-profile/"
        "us.anthropic.claude-3-5-sonnet-20241022-v2:0",

    "Meta Llama - 3.2 90B":
        "arn:aws:bedrock:us-east-1:{account}:inference-profile/"
        "us.meta.llama3-2-90b-instruct-v1:0",

    "Deepseek - R1":
        "arn:aws:bedrock:us-east-1:{account}:inference-profile/"
        "us.deepseek.r1-v1:0",
}

def get_bedrock_client():
    """
    Create a boto3 Bedrock Runtime client using the profile from session_state.
    """
    profile = st.session_state.get("selected_aws_profile", "default")
    session = boto3.Session(profile_name=profile)
    return session.client("bedrock-runtime", region_name="us-east-1")

def get_model_response(user_message: str) -> str:
    """
    Invokes the selected AI model with the given user message.
    Dynamically builds modelId based on selected profile → account ID mapping.
    """
    # 1) Pull in the sidebar choices
    model_name   = st.session_state.get("selected_model", "AWS - Nova Pro")
    temperature  = st.session_state.get("selected_temperature", 0.7)
    top_p        = st.session_state.get("selected_top_p", 0.9)
    max_tokens   = st.session_state.get("selected_max_tokens", 200)
    profile      = st.session_state.get("selected_aws_profile", "default")

    # 2) Resolve the modelId
    if model_name == "AWS - Nova Pro":
        model_id = "amazon.nova-pro-v1:0"
    else:
        account = PROFILE_ACCOUNT_IDS.get(profile)
        if not account:
            return (
                f"No account mapping found for profile '{profile}'.\n"
                "Please update PROFILE_ACCOUNT_IDS in model_handler.py."
            )
        template = ARN_TEMPLATES.get(model_name)
        if not template:
            return f"Invalid model selected: {model_name}"
        model_id = template.format(account=account)

    # 3) Build the payload
    if model_name == "AWS - Nova Pro":
        payload = {
            "messages": [{"role": "user", "content": [{"text": user_message}]}],
            "inferenceConfig": {
                "maxTokens": max_tokens,
                "temperature": temperature,
                "topP": top_p,
                "stopSequences": [],
            },
        }
    elif model_name == "Claude - 3.5 Sonnet v2":
        payload = {
            "messages": [{"role": "user", "content": [{"type": "text", "text": user_message}]}],
            "anthropic_version": "bedrock-2023-05-31",
            "max_tokens": max_tokens,
            "temperature": temperature,
            "top_k": 250,
            "top_p": top_p,
            "stop_sequences": [],
        }
    elif model_name == "Meta Llama - 3.2 90B":
        sys_prompt = "You are a helpful chatbot. Keep responses concise and conversational."
        payload = {
            "prompt": f"{sys_prompt}\nUser: {user_message}\nBot:",
            "max_gen_len": max_tokens,
            "temperature": temperature,
            "top_p": top_p,
        }
    else:  # Deepseek R1
        sys_prompt = "You are a helpful chatbot. Keep responses concise and conversational."
        payload = {
            "prompt": f"{sys_prompt}\nUser: {user_message}\nBot:",
            "temperature": temperature,
            "top_p": top_p,
            "max_tokens": max_tokens,
            "stop": ["User:"],
        }

    logger.info("Request to Bedrock (%s): %s", model_id, json.dumps(payload))

    # 4) Call Bedrock
    client = get_bedrock_client()
    try:
        resp = client.invoke_model(
            modelId=model_id,
            body=json.dumps(payload),
            accept="application/json",
            contentType="application/json",
        )
        body = json.loads(resp["body"].read())
        logger.info("Raw Bedrock response: %s", json.dumps(body))
    except Exception as e:
        return f"Error calling Bedrock: {e}"

    # 5) Extract the reply
    reply = ""
    if model_name == "AWS - Nova Pro":
        for c in body.get("output", {}).get("message", {}).get("content", []):
            reply += c.get("text", "") + " "
    elif model_name == "Claude - 3.5 Sonnet v2":
        for c in body.get("content", []):
            reply += c.get("text", "") + " "
    elif model_name == "Meta Llama - 3.2 90B":
        reply = body.get("generation", "")
    else:  # Deepseek R1
        choices = body.get("choices", [])
        if choices and "text" in choices[0]:
            reply = choices[0]["text"]

    return reply.strip() or "No response found."
