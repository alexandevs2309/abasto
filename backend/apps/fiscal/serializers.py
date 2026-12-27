from rest_framework import serializers
from .models import FiscalDocument


class FiscalDocumentSerializer(serializers.ModelSerializer):
    class Meta:
        model = FiscalDocument
        fields = ['id','company','sale','engine_document_id','tipo_documento','encf','track_id','status','last_error','engine_response','created_at','updated_at']
        read_only_fields = ['id','engine_document_id','encf','track_id','status','last_error','engine_response','created_at','updated_at']


class CreateFiscalDocumentSerializer(serializers.Serializer):
    sale = serializers.UUIDField()
    tipo_documento = serializers.ChoiceField(choices=['31','32','33','34'], default='32')
