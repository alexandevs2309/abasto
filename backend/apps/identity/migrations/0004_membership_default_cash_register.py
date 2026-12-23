from django.db import migrations, models
import django.db.models.deletion


class Migration(migrations.Migration):

    dependencies = [
        ('cash', '0001_initial'),
        ('identity', '0003_user_phone'),
    ]

    operations = [
        migrations.AddField(
            model_name='membership',
            name='default_cash_register',
            field=models.ForeignKey(blank=True, null=True, on_delete=django.db.models.deletion.SET_NULL, related_name='default_memberships', to='cash.cashregister'),
        ),
    ]
