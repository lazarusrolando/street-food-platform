import sys
sys.path.insert(0, 'services/api')

from app.seed_dev import seed_development_data
seed_development_data()
print("Development seed data loaded")